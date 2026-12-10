const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { v4: uuidv4 } = require("uuid");

const { register, login, authMiddleware } = require("./auth");
const { enqueueUpload } = require("./sqs");
const { getFile, deleteFile } = require("./s3");
const { startWorker } = require("./worker");
const {
  listUsers,
  findUserByUsername,
  listItems,
  getItem,
  createFolder,
  updateItem,
  deleteItem,
  canAccess,
  shareItem,
  setJob,
  getJob,
  updateJob,
} = require("./store");

const app = express();
const port = process.env.PORT || 3001;
const TMP_DIR = process.env.TMP_DIR || path.join(__dirname, "..", "tmp");

if (!fs.existsSync(TMP_DIR)) {
  fs.mkdirSync(TMP_DIR, { recursive: true });
}

const upload = multer({
  dest: TMP_DIR,
  limits: { fileSize: 100 * 1024 * 1024 },
});

app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/auth/register", async (req, res) => {
  try {
    const user = await register(req.body.username, req.body.password);
    const session = await login(req.body.username, req.body.password);
    res.status(201).json(session);
  } catch (error) {
    if (error.message === "USERNAME_TAKEN") {
      return res.status(409).json({ error: "El nombre de usuario ya existe" });
    }
    if (
      error.message === "INVALID_USERNAME" ||
      error.message === "INVALID_PASSWORD"
    ) {
      return res.status(400).json({
        error: "Usuario (mín. 3) y contraseña (mín. 4) son obligatorios",
      });
    }
    console.error(error);
    res.status(500).json({ error: "Error al registrar" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const session = await login(req.body.username, req.body.password);
    res.json(session);
  } catch {
    res.status(401).json({ error: "Credenciales inválidas" });
  }
});

app.get("/api/auth/me", authMiddleware, (req, res) => {
  res.json({ user: req.user });
});

app.get("/api/users", authMiddleware, (_req, res) => {
  res.json({
    users: listUsers().filter((u) => u.id !== _req.user.id),
  });
});

app.get("/api/items", authMiddleware, (req, res) => {
  const parentId = req.query.parentId || null;
  const folder = parentId ? getItem(parentId) : null;
  const canEditFolder =
    !parentId || (folder?.type === "folder" && canAccess(folder, req.user.id, "edit"));
  const items = listItems({
    ownerId: req.user.id,
    parentId,
    userId: req.user.id,
  }).map((item) => ({
    ...item,
    canEdit: canAccess(item, req.user.id, "edit") || item.ownerId === req.user.id,
    isOwner: item.ownerId === req.user.id,
  }));
  res.json({ items, canEditFolder });
});

app.post("/api/folders", authMiddleware, (req, res) => {
  const name = String(req.body.name || "").trim();
  const parentId = req.body.parentId || null;

  if (!name) {
    return res.status(400).json({ error: "El nombre de la carpeta es obligatorio" });
  }

  if (parentId) {
    const parent = getItem(parentId);
    if (!parent || parent.type !== "folder") {
      return res.status(404).json({ error: "Carpeta padre no encontrada" });
    }
    if (!canAccess(parent, req.user.id, "edit") && parent.ownerId !== req.user.id) {
      return res.status(403).json({ error: "Sin permiso de edición" });
    }
  }

  const folder = createFolder({
    name,
    parentId,
    ownerId: req.user.id,
  });
  res.status(201).json({ folder });
});

app.post("/api/upload", authMiddleware, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No se recibió ningún archivo" });
    }

    const parentId = req.body.parentId || null;
    if (parentId) {
      const parent = getItem(parentId);
      if (!parent || parent.type !== "folder") {
        fs.unlinkSync(req.file.path);
        return res.status(404).json({ error: "Carpeta no encontrada" });
      }
      if (!canAccess(parent, req.user.id, "edit") && parent.ownerId !== req.user.id) {
        fs.unlinkSync(req.file.path);
        return res.status(403).json({ error: "Sin permiso de edición" });
      }
    }

    const jobId = uuidv4();
    const itemId = uuidv4();
    const s3Key = `uploads/${req.user.id}/${itemId}-${req.file.originalname}`;

    const job = setJob(jobId, {
      id: jobId,
      itemId,
      ownerId: req.user.id,
      parentId,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      tempPath: req.file.path,
      s3Key,
      status: "queued",
      createdAt: new Date().toISOString(),
    });

    await enqueueUpload({ jobId });

    res.status(202).json({
      message: "Archivo encolado para carga",
      job,
    });
  } catch (error) {
    console.error("Error al encolar archivo:", error);
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ error: "Error al encolar el archivo" });
  }
});

app.get("/api/uploads/:jobId", authMiddleware, (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job || job.ownerId !== req.user.id) {
    return res.status(404).json({ error: "Job no encontrado" });
  }
  res.json({ job });
});

app.delete("/api/uploads/:jobId", authMiddleware, (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job || job.ownerId !== req.user.id) {
    return res.status(404).json({ error: "Job no encontrado" });
  }

  if (job.status === "completed") {
    return res.status(409).json({ error: "La carga ya finalizó" });
  }

  if (job.status === "processing") {
    return res.status(409).json({ error: "La carga ya está en proceso en S3" });
  }

  updateJob(job.id, {
    status: "cancelled",
    cancelledAt: new Date().toISOString(),
  });

  if (job.tempPath && fs.existsSync(job.tempPath)) {
    fs.unlinkSync(job.tempPath);
  }

  res.json({ message: "Carga cancelada", jobId: job.id });
});

app.get("/api/files/:id/download", authMiddleware, async (req, res) => {
  try {
    const item = getItem(req.params.id);
    if (!item || item.type !== "file") {
      return res.status(404).json({ error: "Archivo no encontrado" });
    }
    if (!canAccess(item, req.user.id, "read")) {
      return res.status(403).json({ error: "Sin permiso de lectura" });
    }

    const file = await getFile(item.s3Key);
    const bytes = await file.body.transformToByteArray();

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(item.name)}"`
    );
    res.setHeader("Content-Type", file.contentType);
    res.send(Buffer.from(bytes));
  } catch (error) {
    console.error("Error al descargar:", error);
    res.status(500).json({ error: "Error al descargar el archivo" });
  }
});

app.patch("/api/items/:id", authMiddleware, (req, res) => {
  const item = getItem(req.params.id);
  if (!item) return res.status(404).json({ error: "Elemento no encontrado" });

  if (!canAccess(item, req.user.id, "edit") && item.ownerId !== req.user.id) {
    return res.status(403).json({ error: "Sin permiso de edición" });
  }

  const name = String(req.body.name || "").trim();
  if (!name) {
    return res.status(400).json({ error: "Nombre obligatorio" });
  }

  const updated = updateItem(item.id, { name });
  res.json({ item: updated });
});

app.delete("/api/items/:id", authMiddleware, async (req, res) => {
  try {
    const item = getItem(req.params.id);
    if (!item) return res.status(404).json({ error: "Elemento no encontrado" });

    if (!canAccess(item, req.user.id, "edit") && item.ownerId !== req.user.id) {
      return res.status(403).json({ error: "Sin permiso de edición" });
    }

    const removed = deleteItem(item.id);
    for (const entry of removed) {
      if (entry.type === "file" && entry.s3Key) {
        try {
          await deleteFile(entry.s3Key);
        } catch (error) {
          console.error("Error borrando de S3:", error.message);
        }
      }
    }

    res.json({ message: "Eliminado", deleted: removed.length });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al eliminar" });
  }
});

app.post("/api/items/:id/share", authMiddleware, (req, res) => {
  const item = getItem(req.params.id);
  if (!item) return res.status(404).json({ error: "Elemento no encontrado" });

  if (item.ownerId !== req.user.id) {
    return res.status(403).json({ error: "Solo el dueño puede compartir" });
  }

  const username = String(req.body.username || "").trim();
  const permission = req.body.permission === "edit" ? "edit" : "read";

  const target = findUserByUsername(username);
  if (!target) {
    return res.status(404).json({ error: "Usuario destino no encontrado" });
  }
  if (target.id === req.user.id) {
    return res.status(400).json({ error: "No puedes compartirte a ti mismo" });
  }

  const updated = shareItem(item.id, target.id, permission);
  res.json({
    item: updated,
    sharedWith: { id: target.id, username: target.username, permission },
  });
});

app.listen(port, () => {
  console.log(`Backend corriendo en http://localhost:${port}`);
  startWorker();
});
