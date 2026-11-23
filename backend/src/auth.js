const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const {
  createUser,
  findUserByUsername,
  findUserById,
} = require("./store");

const JWT_SECRET = process.env.JWT_SECRET || "drive-local-secret";
const JWT_EXPIRES = "7d";

function sanitizeUser(user) {
  return { id: user.id, username: user.username };
}

async function register(username, password) {
  const cleanUsername = String(username || "").trim();
  if (!cleanUsername || cleanUsername.length < 3) {
    throw new Error("INVALID_USERNAME");
  }
  if (!password || String(password).length < 4) {
    throw new Error("INVALID_PASSWORD");
  }

  const passwordHash = await bcrypt.hash(password, 10);
  return createUser(cleanUsername, passwordHash);
}

async function login(username, password) {
  const user = findUserByUsername(username);
  if (!user) throw new Error("INVALID_CREDENTIALS");

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) throw new Error("INVALID_CREDENTIALS");

  const token = jwt.sign(
    { sub: user.id, username: user.username },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES }
  );

  return { token, user: sanitizeUser(user) };
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: "No autenticado" });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = findUserById(payload.sub);
    if (!user) {
      return res.status(401).json({ error: "Usuario no encontrado" });
    }
    req.user = sanitizeUser(user);
    next();
  } catch {
    return res.status(401).json({ error: "Token inválido" });
  }
}

module.exports = {
  register,
  login,
  authMiddleware,
};
