const API_BASE = "/api";

function getToken() {
  return localStorage.getItem("drive_token");
}

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  if (options.body && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(options.body);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Error en la solicitud");
  }
  return data;
}

export const api = {
  register: (username, password) =>
    request("/auth/register", {
      method: "POST",
      body: { username, password },
    }),
  login: (username, password) =>
    request("/auth/login", {
      method: "POST",
      body: { username, password },
    }),
  me: () => request("/auth/me"),
  users: () => request("/users"),
  items: (parentId) =>
    request(`/items${parentId ? `?parentId=${encodeURIComponent(parentId)}` : ""}`),
  createFolder: (name, parentId) =>
    request("/folders", {
      method: "POST",
      body: { name, parentId },
    }),
  upload: (file, parentId, { onProgress, signal } = {}) =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const formData = new FormData();
      formData.append("file", file);
      if (parentId) formData.append("parentId", parentId);

      xhr.open("POST", `${API_BASE}/upload`);
      const token = getToken();
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText || "{}");
          if (xhr.status >= 200 && xhr.status < 300) resolve(data);
          else reject(new Error(data.error || "Error al subir"));
        } catch {
          reject(new Error("Error al subir"));
        }
      };

      xhr.onerror = () => reject(new Error("Error de red"));
      xhr.onabort = () => reject(new Error("CANCELLED"));

      if (signal) {
        signal.addEventListener("abort", () => xhr.abort());
      }

      xhr.send(formData);
    }),
  jobStatus: (jobId) => request(`/uploads/${jobId}`),
  cancelUpload: (jobId) =>
    request(`/uploads/${jobId}`, { method: "DELETE" }),
  renameItem: (id, name) =>
    request(`/items/${id}`, { method: "PATCH", body: { name } }),
  deleteItem: (id) => request(`/items/${id}`, { method: "DELETE" }),
  shareItem: (id, username, permission) =>
    request(`/items/${id}/share`, {
      method: "POST",
      body: { username, permission },
    }),
  fileBlob: async (id, signal) => {
    const response = await fetch(`${API_BASE}/files/${id}/download`, {
      headers: { Authorization: `Bearer ${getToken()}` },
      signal,
    });
    if (!response.ok) throw new Error("No se pudo obtener el archivo");
    return response.blob();
  },
};
