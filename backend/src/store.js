const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const DATA_FILE = path.join(DATA_DIR, "store.json");

const defaultState = () => ({
  users: [],
  items: [],
  jobs: {},
});

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultState(), null, 2));
  }
}

function readStore() {
  ensureDataFile();
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function writeStore(state) {
  ensureDataFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2));
}

function findUserByUsername(username) {
  return readStore().users.find(
    (u) => u.username.toLowerCase() === username.toLowerCase()
  );
}

function findUserById(id) {
  return readStore().users.find((u) => u.id === id);
}

function createUser(username, passwordHash) {
  const state = readStore();
  if (
    state.users.some((u) => u.username.toLowerCase() === username.toLowerCase())
  ) {
    throw new Error("USERNAME_TAKEN");
  }

  const user = {
    id: uuidv4(),
    username,
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  state.users.push(user);
  writeStore(state);
  return { id: user.id, username: user.username };
}

function listUsers() {
  return readStore().users.map((u) => ({ id: u.id, username: u.username }));
}

function getItem(id) {
  return readStore().items.find((i) => i.id === id);
}

function listItems({ ownerId, parentId = null, userId }) {
  const state = readStore();
  return state.items.filter((item) => {
    const isOwner = item.ownerId === ownerId || item.ownerId === userId;
    const directShare =
      item.sharedWith?.includes(userId) || Boolean(item.permissions?.[userId]);

    // En la raíz: lo propio + lo compartido directamente
    if (parentId === null) {
      if (item.parentId === null && (isOwner || directShare)) return true;
      if (directShare && !isOwner) return true;
      return false;
    }

    if (item.parentId !== parentId) return false;
    return canAccess(item, userId, "read");
  });
}

function createFolder({ name, parentId, ownerId }) {
  const state = readStore();
  const folder = {
    id: uuidv4(),
    name,
    type: "folder",
    parentId: parentId || null,
    ownerId,
    permissions: {},
    sharedWith: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  state.items.push(folder);
  writeStore(state);
  return folder;
}

function createFileItem(data) {
  const state = readStore();
  const item = {
    id: data.id || uuidv4(),
    name: data.name,
    type: "file",
    parentId: data.parentId || null,
    ownerId: data.ownerId,
    s3Key: data.s3Key,
    size: data.size,
    mimeType: data.mimeType,
    permissions: {},
    sharedWith: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  state.items.push(item);
  writeStore(state);
  return item;
}

function updateItem(id, updates) {
  const state = readStore();
  const index = state.items.findIndex((i) => i.id === id);
  if (index === -1) return null;
  state.items[index] = {
    ...state.items[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  writeStore(state);
  return state.items[index];
}

function deleteItem(id) {
  const state = readStore();
  const item = state.items.find((i) => i.id === id);
  if (!item) return null;

  const toDelete = new Set([id]);

  if (item.type === "folder") {
    let changed = true;
    while (changed) {
      changed = false;
      for (const child of state.items) {
        if (toDelete.has(child.parentId) && !toDelete.has(child.id)) {
          toDelete.add(child.id);
          changed = true;
        }
      }
    }
  }

  const removed = state.items.filter((i) => toDelete.has(i.id));
  state.items = state.items.filter((i) => !toDelete.has(i.id));
  writeStore(state);
  return removed;
}

function getAncestorPermission(item, userId) {
  if (!item) return null;
  let current = item;
  const state = readStore();

  while (current) {
    if (current.ownerId === userId) return "edit";
    if (current.permissions?.[userId]) return current.permissions[userId];
    if (current.sharedWith?.includes(userId)) {
      return current.permissions?.[userId] || "read";
    }
    current = current.parentId
      ? state.items.find((i) => i.id === current.parentId)
      : null;
  }
  return null;
}

function canAccess(item, userId, mode = "read") {
  if (!item) return false;
  if (item.ownerId === userId) return true;

  const permission = getAncestorPermission(item, userId);
  if (!permission) return false;
  if (mode === "read") return true;
  return permission === "edit";
}

function shareItem(itemId, targetUserId, permission = "read") {
  const state = readStore();
  const index = state.items.findIndex((i) => i.id === itemId);
  if (index === -1) return null;

  const item = state.items[index];
  item.permissions = item.permissions || {};
  item.sharedWith = item.sharedWith || [];
  item.permissions[targetUserId] = permission;
  if (!item.sharedWith.includes(targetUserId)) {
    item.sharedWith.push(targetUserId);
  }
  item.updatedAt = new Date().toISOString();
  state.items[index] = item;
  writeStore(state);
  return item;
}

function setJob(jobId, job) {
  const state = readStore();
  state.jobs[jobId] = job;
  writeStore(state);
  return job;
}

function getJob(jobId) {
  return readStore().jobs[jobId] || null;
}

function updateJob(jobId, updates) {
  const state = readStore();
  if (!state.jobs[jobId]) return null;
  state.jobs[jobId] = { ...state.jobs[jobId], ...updates };
  writeStore(state);
  return state.jobs[jobId];
}

module.exports = {
  findUserByUsername,
  findUserById,
  createUser,
  listUsers,
  getItem,
  listItems,
  createFolder,
  createFileItem,
  updateItem,
  deleteItem,
  canAccess,
  shareItem,
  setJob,
  getJob,
  updateJob,
};
