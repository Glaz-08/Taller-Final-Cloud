import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";

function formatSize(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
  const [parentId, setParentId] = useState(null);
  const [path, setPath] = useState([{ id: null, name: "Mi Drive" }]);
  const [items, setItems] = useState([]);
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

  const folders = useMemo(
    () => items.filter((i) => i.type === "folder"),
    [items]
  );
  const files = useMemo(() => items.filter((i) => i.type === "file"), [items]);

  async function refresh() {
    if (!user) return;
    try {
      const [itemsRes, usersRes] = await Promise.all([
        api.items(parentId),
        api.users(),
      ]);
      setItems(itemsRes.items);
      setUsers(usersRes.users);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    refresh();
  }, [user, parentId]);

  function logout() {
    localStorage.removeItem("drive_token");
    localStorage.removeItem("drive_user");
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

  function openFolder(folder) {
    setParentId(folder.id);
    setPath((prev) => [...prev, { id: folder.id, name: folder.name }]);
  }

  function goToBreadcrumb(index) {
    const crumb = path[index];
    setParentId(crumb.id);
    setPath(path.slice(0, index + 1));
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
      const response = await fetch(api.downloadUrl(item.id), {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("drive_token")}`,
        },
      });
      if (!response.ok) throw new Error("No se pudo descargar");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = item.name;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  }

  if (!user) {
    return <AuthScreen onAuth={setUser} />;
  }

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>Mi Drive</h1>
          <p>Conectado como <strong>{user.username}</strong></p>
        </div>
        <button className="ghost" onClick={logout}>
          Cerrar sesión
        </button>
      </header>

      <nav className="breadcrumbs">
        {path.map((crumb, index) => (
          <button key={`${crumb.id}-${index}`} onClick={() => goToBreadcrumb(index)}>
            {crumb.name}
          </button>
        ))}
      </nav>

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
        <button onClick={() => fileInputRef.current?.click()}>
          Subir archivos
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </section>

      <div
        className={`dropzone ${dragging ? "dragging" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
      >
        Arrastra imágenes, audio, video o documentos aquí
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
                  <span className="icon">📁</span>
                  <strong>{folder.name}</strong>
                </button>
                <div className="card-actions">
                  {folder.isOwner && (
                    <button onClick={() => setShareTarget(folder)}>Compartir</button>
                  )}
                  {folder.canEdit && (
                    <>
                      <button onClick={() => renameItem(folder)}>Renombrar</button>
                      <button onClick={() => removeItem(folder)}>Eliminar</button>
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
                <div className="card-main">
                  <span className="icon">📄</span>
                  <div>
                    <strong>{file.name}</strong>
                    <p className="muted">{formatSize(file.size)}</p>
                  </div>
                </div>
                <div className="card-actions">
                  <button onClick={() => downloadFile(file)}>Descargar</button>
                  {file.isOwner && (
                    <button onClick={() => setShareTarget(file)}>Compartir</button>
                  )}
                  {file.canEdit && (
                    <>
                      <button onClick={() => renameItem(file)}>Renombrar</button>
                      <button onClick={() => removeItem(file)}>Eliminar</button>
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
