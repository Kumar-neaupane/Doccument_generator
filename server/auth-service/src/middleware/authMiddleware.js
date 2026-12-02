const jwt = require("jsonwebtoken");

const COOKIE_NAME = "token";

function readCookie(req, name) {
  const raw = req.headers?.cookie;
  if (!raw) return null;

  const pairs = raw.split(";");
  for (const pair of pairs) {
    const separator = pair.indexOf("=");
    if (separator === -1) continue;

    const key = pair.slice(0, separator).trim();
    if (key !== name) continue;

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

module.exports = authMiddleware;
module.exports.COOKIE_NAME = COOKIE_NAME;
module.exports.readCookie = readCookie;
