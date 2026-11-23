const express = require("express");
const cors = require("cors");
const multer = require("multer");
const { v4: uuidv4 } = require("uuid");
const { uploadFile, listFiles, getFile } = require("./s3");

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

async function handleDownload(req, res) {
  try {
    const key = req.query.key;
    if (!key) {
      return res.status(400).json({ error: "Key requerida" });
    }

    const file = await getFile(key);
    const bytes = await file.body.transformToByteArray();

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${file.filename}"`
    );
    res.setHeader("Content-Type", file.contentType);
    res.send(Buffer.from(bytes));
  } catch (error) {
    console.error("Error al descargar archivo:", error);
    res.status(500).json({ error: "Error al descargar el archivo" });
  }
}

app.get("/api/download", handleDownload);

app.get(/^\/api\/files\/(.+)\/download$/, (req, res) => {
  req.query = { key: decodeURIComponent(req.params[0]) };
  handleDownload(req, res);
});

app.listen(port, () => {
  console.log(`Backend corriendo en http://localhost:${port}`);
});
