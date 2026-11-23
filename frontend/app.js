const API_BASE = "/api";

const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("fileInput");
const uploadStatus = document.getElementById("uploadStatus");
const fileList = document.getElementById("fileList");

dropzone.addEventListener("click", () => fileInput.click());

dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("dragover");
});

dropzone.addEventListener("dragleave", () => {
  dropzone.classList.remove("dragover");
});

dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
  handleFiles(e.dataTransfer.files);
});

fileInput.addEventListener("change", (e) => {
  handleFiles(e.target.files);
  fileInput.value = "";
});

async function handleFiles(files) {
  if (!files.length) return;

  for (const file of files) {
    await uploadFile(file);
  }

  await loadFiles();
}

async function uploadFile(file) {
  showStatus(`Subiendo ${file.name}...`, "success");

  const formData = new FormData();
  formData.append("file", file);

  try {
    const response = await fetch(`${API_BASE}/upload`, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) throw new Error("Error al subir");

    showStatus(`${file.name} subido correctamente`, "success");
    setTimeout(() => hideStatus(), 3000);
  } catch {
    showStatus(`Error al subir ${file.name}`, "error");
  }
}

async function loadFiles() {
  try {
    const response = await fetch(`${API_BASE}/files`);
    const data = await response.json();
    renderFiles(data.files);
  } catch {
    fileList.innerHTML =
      '<li class="empty-state">Error al cargar archivos</li>';
  }
}

function renderFiles(files) {
  if (!files.length) {
    fileList.innerHTML =
      '<li class="empty-state">No hay archivos subidos aún</li>';
    return;
  }

  fileList.innerHTML = files
    .map(
      (file) => `
    <li class="file-item">
      <div class="file-info">
        <span class="file-name">${escapeHtml(file.name)}</span>
        <span class="file-meta">${formatSize(file.size)} · ${formatDate(file.lastModified)}</span>
      </div>
      <button class="btn-download" data-key="${escapeHtml(file.key)}">Descargar</button>
    </li>
  `
    )
    .join("");

  fileList.querySelectorAll(".btn-download").forEach((btn) => {
    btn.addEventListener("click", () => downloadFile(btn.dataset.key, btn));
  });
}

async function downloadFile(key, btn) {
  btn.disabled = true;
  btn.textContent = "Descargando...";

  try {
    const url = `${API_BASE}/download?key=${encodeURIComponent(key)}`;
    const link = document.createElement("a");
    link.href = url;
    link.download = "";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch {
    showStatus("Error al descargar el archivo", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Descargar";
  }
}

function showStatus(message, type) {
  uploadStatus.textContent = message;
  uploadStatus.className = `upload-status ${type}`;
}

function hideStatus() {
  uploadStatus.className = "upload-status hidden";
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateStr) {
  return new Date(dateStr).toLocaleString("es-CL");
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

loadFiles();
