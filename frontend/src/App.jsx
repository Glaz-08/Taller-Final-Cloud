import { useEffect, useMemo, useRef, useState } from "react";
import { Download } from "reicon-react/icons/Download";
import { Edit } from "reicon-react/icons/Edit";
import { FileText } from "reicon-react/icons/FileText";
import { Folder } from "reicon-react/icons/Folder";
import { Share } from "reicon-react/icons/Share";
import { Trash } from "reicon-react/icons/Trash";
import { User } from "reicon-react/icons/User";
import { api } from "./api";

const ROOT_PATH = [{ id: null, name: "Inicio" }];
const FOLDER_PATH_KEY = "drive_folder_path";
const PREVIEW_IMAGE_TYPES = new Set([
  "image/avif", "image/bmp", "image/gif", "image/jpeg", "image/png", "image/webp",
]);

function restoreFolderPath(userId) {
  if (!userId) return ROOT_PATH;

  try {
    const saved = JSON.parse(sessionStorage.getItem(FOLDER_PATH_KEY));
    if (
      saved?.userId === userId &&
      Array.isArray(saved.folders) &&
      saved.folders.every(
        (folder) => typeof folder?.id === "string" && typeof folder.name === "string"
      )
    ) {
      return [...ROOT_PATH, ...saved.folders];
    }
  } catch {
    // Si no se puede recuperar la ruta, abre Inicio.
  }

  return ROOT_PATH;
}

function formatSize(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function CardAction({ icon: Icon, label, onClick }) {
  return (
    <button type="button" aria-label={label} onClick={onClick}>
      <Icon size={18} aria-hidden="true" />
      <span className="card-action-label" aria-hidden="true">{label}</span>
    </button>
  );
}

function ImagePreview({ id, name }) {
  const previewRef = useRef(null);
  const [source, setSource] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl;
    const observer = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting || controller.signal.aborted) return;
      observer.disconnect();

      try {
        const image = await api.fileBlob(id, controller.signal);
        if (controller.signal.aborted) return;
        if (!PREVIEW_IMAGE_TYPES.has(image.type)) {
          setFailed(true);
          return;
        }
        objectUrl = URL.createObjectURL(image);
        setSource(objectUrl);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    });

    observer.observe(previewRef.current);
    return () => {
      observer.disconnect();
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);

  return (
    <div className="image-preview" ref={previewRef}>
      {source && !failed ? (
        <img src={source} alt={`Vista previa de ${name}`} onError={() => setFailed(true)} />
      ) : (
        <span>{failed ? "Vista previa no disponible" : "Cargando vista previa…"}</span>
      )}
    </div>
  );
}

function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const session =
        mode === "login"
          ? await api.login(username, password)
          : await api.register(username, password);
      localStorage.setItem("drive_token", session.token);
      localStorage.setItem("drive_user", JSON.stringify(session.user));
      onAuth(session.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>Mi Drive</h1>
        <p>Clon multiusuario con LocalStack, S3 y colas SQS</p>

        <label>
          Usuario
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="nombre único"
            required
          />
        </label>

        <label>
          Contraseña
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        {error && <div className="banner error">{error}</div>}

        <button type="submit" disabled={loading}>
          {loading ? "Espera..." : mode === "login" ? "Entrar" : "Registrarse"}
        </button>

        <button
          type="button"
          className="link-btn"
          onClick={() => setMode(mode === "login" ? "register" : "login")}
        >
          {mode === "login"
            ? "¿No tienes cuenta? Regístrate"
            : "¿Ya tienes cuenta? Inicia sesión"}
        </button>
      </form>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem("drive_user");
    return raw ? JSON.parse(raw) : null;
  });
  const [path, setPath] = useState(() => restoreFolderPath(user?.id));
  const parentId = path[path.length - 1].id;
  const location = useMemo(() => ({ user, parentId }), [user, parentId]);
  const activeLocation = useRef(null);
  const [folderContents, setFolderContents] = useState(null);
  const [users, setUsers] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [folderName, setFolderName] = useState("");
  const [uploads, setUploads] = useState([]);
  const [shareTarget, setShareTarget] = useState(null);
  const [shareUsername, setShareUsername] = useState("");
  const [sharePermission, setSharePermission] = useState("read");
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef(null);
  const abortControllers = useRef({});

  const contents = folderContents?.location === location ? folderContents : null;
  const canUpload = parentId === null || contents?.canEditFolder === true;
  const folders = contents?.items.filter((item) => item.type === "folder") ?? [];
  const files = contents?.items.filter((item) => item.type === "file") ?? [];

  async function refresh() {
    if (!user || activeLocation.current !== location) return;
    try {
      const [itemsRes, usersRes] = await Promise.all([
        api.items(parentId),
        api.users(),
      ]);
      if (activeLocation.current !== location) return;
      setFolderContents({ location, ...itemsRes });
      setUsers(usersRes.users);
      setError("");
    } catch (err) {
      if (activeLocation.current === location) setError(err.message);
    }
  }

  useEffect(() => {
    activeLocation.current = location;
    refresh();
    return () => {
      activeLocation.current = null;
    };
  }, [location]);

  function logout() {
    localStorage.removeItem("drive_token");
    localStorage.removeItem("drive_user");
    navigateTo(ROOT_PATH);
    setUser(null);
  }

  async function createFolder(event) {
    event.preventDefault();
    if (!folderName.trim()) return;
    try {
      await api.createFolder(folderName.trim(), parentId);
      setFolderName("");
      setNotice("Carpeta creada");
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  function navigateTo(nextPath) {
    setDragging(false);
    setPath(nextPath);
    try {
      if (nextPath.length === 1) {
        sessionStorage.removeItem(FOLDER_PATH_KEY);
      } else {
        sessionStorage.setItem(
          FOLDER_PATH_KEY,
          JSON.stringify({ userId: user.id, folders: nextPath.slice(1) })
        );
      }
    } catch {
      // La navegación sigue funcionando si no se puede guardar la ruta.
    }
  }

  function openFolder(folder) {
    navigateTo([...path, { id: folder.id, name: folder.name }]);
  }

  function goToBreadcrumb(index) {
    navigateTo(path.slice(0, index + 1));
  }

  async function pollJob(jobId, uploadId) {
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 700));
      try {
        const { job } = await api.jobStatus(jobId);
        setUploads((prev) =>
          prev.map((u) =>
            u.id === uploadId ? { ...u, status: job.status, progress: job.status === "completed" ? 100 : u.progress } : u
          )
        );
        if (["completed", "failed", "cancelled"].includes(job.status)) {
          if (job.status === "completed") await refresh();
          return;
        }
      } catch {
        return;
      }
    }
  }

  async function handleFiles(fileList) {
    if (!canUpload) return;
    const selected = Array.from(fileList || []);
    if (!selected.length) return;

    for (const file of selected) {
      const uploadId = `${Date.now()}-${file.name}`;
      const controller = new AbortController();
      abortControllers.current[uploadId] = controller;

      setUploads((prev) => [
        {
          id: uploadId,
          name: file.name,
          progress: 0,
          status: "uploading",
          jobId: null,
        },
        ...prev,
      ]);

      try {
        const result = await api.upload(file, parentId, {
          signal: controller.signal,
          onProgress: (progress) => {
            setUploads((prev) =>
              prev.map((u) => (u.id === uploadId ? { ...u, progress } : u))
            );
          },
        });

        const jobId = result.job.id;
        setUploads((prev) =>
          prev.map((u) =>
            u.id === uploadId
              ? { ...u, jobId, status: "queued", progress: 100 }
              : u
          )
        );
        pollJob(jobId, uploadId);
      } catch (err) {
        if (err.message === "CANCELLED") {
          setUploads((prev) =>
            prev.map((u) =>
              u.id === uploadId ? { ...u, status: "cancelled" } : u
            )
          );
        } else {
          setUploads((prev) =>
            prev.map((u) =>
              u.id === uploadId ? { ...u, status: "failed" } : u
            )
          );
          setError(err.message);
        }
      } finally {
        delete abortControllers.current[uploadId];
      }
    }
  }

  async function cancelUpload(upload) {
    const controller = abortControllers.current[upload.id];
    if (controller) controller.abort();

    if (upload.jobId) {
      try {
        await api.cancelUpload(upload.jobId);
      } catch (err) {
        setError(err.message);
      }
    }

    setUploads((prev) =>
      prev.map((u) =>
        u.id === upload.id ? { ...u, status: "cancelled" } : u
      )
    );
  }

  async function renameItem(item) {
    const name = window.prompt("Nuevo nombre", item.name);
    if (!name || name === item.name) return;
    try {
      await api.renameItem(item.id, name.trim());
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function removeItem(item) {
    if (!window.confirm(`¿Eliminar "${item.name}"?`)) return;
    try {
      await api.deleteItem(item.id);
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitShare(event) {
    event.preventDefault();
    if (!shareTarget) return;
    try {
      await api.shareItem(shareTarget.id, shareUsername.trim(), sharePermission);
      setNotice(`Compartido con ${shareUsername}`);
      setShareTarget(null);
      setShareUsername("");
      setSharePermission("read");
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function downloadFile(item) {
    try {
      const blob = await api.fileBlob(item.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = item.name;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("No se pudo descargar");
    }
  }

  if (!user) {
    return <AuthScreen onAuth={setUser} />;
  }

  return (
    <div className="app">
      <header className="topbar">
        <h1>Mi Drive</h1>
        <div className="topbar-account">
          <div className="account-identity">
            <strong>{user.username}</strong>
            <span className="account-avatar" aria-hidden="true">
              <User size={20} />
            </span>
          </div>
          <button type="button" className="ghost" onClick={logout}>
            Cerrar sesión
          </button>
        </div>
      </header>

      {path.length > 1 && (
        <nav className="breadcrumbs" aria-label="Ruta de carpetas">
          {path.map((crumb, index) => (
            <button key={`${crumb.id}-${index}`} onClick={() => goToBreadcrumb(index)}>
              {crumb.name}
            </button>
          ))}
        </nav>
      )}

      {(error || notice) && (
        <div className={`banner ${error ? "error" : "ok"}`}>
          {error || notice}
          <button
            onClick={() => {
              setError("");
              setNotice("");
            }}
          >
            ×
          </button>
        </div>
      )}

      <section className="toolbar">
        <form onSubmit={createFolder} className="inline-form">
          <input
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            placeholder="Nueva carpeta"
          />
          <button type="submit">Crear carpeta</button>
        </form>
        <button
          type="button"
          disabled={!canUpload}
          onClick={() => fileInputRef.current?.click()}
        >
          Subir archivos
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          hidden
          disabled={!canUpload}
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </section>

      <div
        className={`dropzone ${canUpload && dragging ? "dragging" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = canUpload ? "copy" : "none";
          setDragging(canUpload);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
      >
        {canUpload
          ? "Arrastra imágenes, audio, video o documentos aquí"
          : contents
            ? "No tienes permiso para subir archivos a esta carpeta"
            : "Comprobando permisos de la carpeta…"}
      </div>

      {uploads.length > 0 && (
        <section className="uploads">
          <h2>Cargas</h2>
          <ul>
            {uploads.map((upload) => (
              <li key={upload.id}>
                <div>
                  <strong>{upload.name}</strong>
                  <span>
                    {upload.status} · {upload.progress}%
                  </span>
                </div>
                {["uploading", "queued"].includes(upload.status) && (
                  <button onClick={() => cancelUpload(upload)}>Cancelar</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="grid-section">
        <h2>Carpetas</h2>
        {folders.length === 0 ? (
          <p className="muted">No hay carpetas aquí</p>
        ) : (
          <div className="grid">
            {folders.map((folder) => (
              <article key={folder.id} className="card">
                <button className="card-main" onClick={() => openFolder(folder)}>
                  <Folder className="icon" aria-hidden="true" />
                  <strong>{folder.name}</strong>
                </button>
                <div className="card-actions">
                  {folder.isOwner && (
                    <CardAction icon={Share} label="Compartir" onClick={() => setShareTarget(folder)} />
                  )}
                  {folder.canEdit && (
                    <>
                      <CardAction icon={Edit} label="Renombrar" onClick={() => renameItem(folder)} />
                      <CardAction icon={Trash} label="Eliminar" onClick={() => removeItem(folder)} />
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="grid-section">
        <h2>Archivos</h2>
        {files.length === 0 ? (
          <p className="muted">No hay archivos aquí</p>
        ) : (
          <div className="grid">
            {files.map((file) => (
              <article key={file.id} className="card">
                {PREVIEW_IMAGE_TYPES.has(file.mimeType) && (
                  <ImagePreview id={file.id} name={file.name} />
                )}
                <div className="card-main">
                  <FileText className="icon" aria-hidden="true" />
                  <div>
                    <strong>{file.name}</strong>
                    <p className="muted">{formatSize(file.size)}</p>
                  </div>
                </div>
                <div className="card-actions">
                  <CardAction icon={Download} label="Descargar" onClick={() => downloadFile(file)} />
                  {file.isOwner && (
                    <CardAction icon={Share} label="Compartir" onClick={() => setShareTarget(file)} />
                  )}
                  {file.canEdit && (
                    <>
                      <CardAction icon={Edit} label="Renombrar" onClick={() => renameItem(file)} />
                      <CardAction icon={Trash} label="Eliminar" onClick={() => removeItem(file)} />
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {shareTarget && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={submitShare}>
            <h3>Compartir “{shareTarget.name}”</h3>
            <p>Comparte por nombre de usuario único</p>
            <label>
              Usuario
              <input
                list="users-list"
                value={shareUsername}
                onChange={(e) => setShareUsername(e.target.value)}
                required
              />
              <datalist id="users-list">
                {users.map((u) => (
                  <option key={u.id} value={u.username} />
                ))}
              </datalist>
            </label>
            <label>
              Permiso
              <select
                value={sharePermission}
                onChange={(e) => setSharePermission(e.target.value)}
              >
                <option value="read">Solo lectura</option>
                <option value="edit">Edición (renombrar/eliminar)</option>
              </select>
            </label>
            <div className="modal-actions">
              <button type="button" className="ghost" onClick={() => setShareTarget(null)}>
                Cancelar
              </button>
              <button type="submit">Compartir</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
