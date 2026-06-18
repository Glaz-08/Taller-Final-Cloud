const express = require("express");
const cors = require("cors");
const multer = require("multer");
const { v4: uuidv4 } = require("uuid");
const { uploadFile, listFiles, getDownloadUrl } = require("./s3");

const app = express();
const port = process.env.PORT || 3001;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
});

app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/upload", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No se recibió ningún archivo" });
    }

    const key = `uploads/${uuidv4()}-${req.file.originalname}`;
    await uploadFile(key, req.file.buffer, req.file.mimetype);

    res.status(201).json({
      message: "Archivo subido correctamente",
      file: {
        key,
        name: req.file.originalname,
        size: req.file.size,
        type: req.file.mimetype,
      },
    });
  } catch (error) {
    console.error("Error al subir archivo:", error);
    res.status(500).json({ error: "Error al subir el archivo" });
  }
});

app.get("/api/files", async (_req, res) => {
  try {
    const files = await listFiles(3);
    res.json({ files });
  } catch (error) {
    console.error("Error al listar archivos:", error);
    res.status(500).json({ error: "Error al listar archivos" });
  }
});

app.get("/api/files/:key/download", async (req, res) => {
  try {
    const key = decodeURIComponent(req.params.key);
    const url = await getDownloadUrl(key);
    res.json({ downloadUrl: url });
  } catch (error) {
    console.error("Error al generar URL de descarga:", error);
    res.status(500).json({ error: "Error al generar URL de descarga" });
  }
});

app.listen(port, () => {
  console.log(`Backend corriendo en http://localhost:${port}`);
});
