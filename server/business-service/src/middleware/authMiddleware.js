const jwt = require("jsonwebtoken");

const COOKIE_NAME = "token";

function readCookie(req, name) {
  const raw = req.headers?.cookie;
  if (!raw) return null;

  for (const pair of raw.split(";")) {
    const separator = pair.indexOf("=");
    if (separator === -1) continue;

    if (pair.slice(0, separator).trim() !== name) continue;

    const value = pair.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  return null;
}

function authMiddleware(req, res, next) {
  const token = readCookie(req, COOKIE_NAME);

  if (!token) {
    return res.status(401).json({ success: false, message: "Authentication required." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (!decoded?.id || (decoded.type && decoded.type !== "access")) {
      throw new Error("Invalid token");
    }

    req.user = {
      id: decoded.id,
      email: decoded.email,
      fullName: decoded.fullName,
    };

    return next();
  } catch {
    return res.status(401).json({ success: false, message: "Authentication is invalid or expired." });
  }
}

function verifyInternalToken(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";

  if (!token) {
    return res.status(401).json({ success: false, message: "Internal authentication required." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.type !== "service" || decoded.purpose !== "business-create") {
      throw new Error("Invalid internal token");
    }

    return next();
  } catch {
    return res.status(401).json({ success: false, message: "Internal authentication is invalid." });
  }
}

module.exports = authMiddleware;
module.exports.authMiddleware = authMiddleware;
module.exports.verifyInternalToken = verifyInternalToken;
module.exports.COOKIE_NAME = COOKIE_NAME;
module.exports.readCookie = readCookie;
