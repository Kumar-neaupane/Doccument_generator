const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "../.env") });

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const { createProxyMiddleware, fixRequestBody } = require("http-proxy-middleware");

const parseAllowedOrigins = (value) => {
  const origins = [...new Set(String(value || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean))];

  return origins.length > 0 ? origins : ["http://localhost:5173"];
};

const serviceUrl = (url, hostport, fallback) => {
  const configuredUrl = String(url || "").trim();

  if (configuredUrl) return configuredUrl;

  const privateHostport = String(hostport || "").trim();

  if (privateHostport) return `http://${privateHostport}`;

  return fallback;
};

const app = express();
const PORT = process.env.PORT || 5000;
const allowedOrigins = parseAllowedOrigins(process.env.FRONTEND_URL);
const AUTH_SERVICE_URL = serviceUrl(process.env.AUTH_SERVICE_URL, process.env.AUTH_SERVICE_HOSTPORT, "http://localhost:5001");
const BUSINESS_SERVICE_URL = serviceUrl(process.env.BUSINESS_SERVICE_URL, process.env.BUSINESS_SERVICE_HOSTPORT, "http://localhost:5002");
const DOCUMENT_SERVICE_URL = serviceUrl(process.env.DOCUMENT_SERVICE_URL, process.env.DOCUMENT_SERVICE_HOSTPORT, "http://localhost:5003");
const TEMPLATE_SERVICE_URL = serviceUrl(process.env.TEMPLATE_SERVICE_URL, process.env.TEMPLATE_SERVICE_HOSTPORT, "http://localhost:5004");

const authPaths = new Set([
  "/api/auth/register",
  "/api/auth/login",
  "/api/auth/me",
  "/api/auth/logout",
]);
const businessPaths = new Set(["/api/businesses/me"]);
const documentPaths = new Set(["/api/documents", "/api/documents/upload"]);
const documentItemPattern = /^\/api\/documents\/[^/]+$/;
const documentDownloadPattern = /^\/api\/documents\/[^/]+\/download$/;
const templatePaths = new Set(["/api/templates", "/api/templates/generated"]);
const templateFieldStatusPattern = /^\/api\/templates\/[^/]+\/field-status$/;
const templateGenerationPattern = /^\/api\/templates\/[^/]+\/generate$/;
const generatedDocumentPattern = /^\/api\/templates\/generated\/[^/]+$/;
const generatedDownloadPattern = /^\/api\/templates\/generated\/[^/]+\/download$/;

app.use(helmet());
app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  exposedHeaders: ["Content-Disposition"],
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan("dev"));
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100
}));

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    service: "API Gateway",
    message: "Service is running"
  });
});

app.use(createProxyMiddleware({
  target: AUTH_SERVICE_URL,
  changeOrigin: true,
  cookieDomainRewrite: "",
  pathFilter: (requestPath) => authPaths.has(requestPath.split("?")[0]),
  on: { proxyReq: fixRequestBody },
}));

app.use(createProxyMiddleware({
  target: BUSINESS_SERVICE_URL,
  changeOrigin: true,
  cookieDomainRewrite: "",
  pathFilter: (requestPath) => businessPaths.has(requestPath.split("?")[0]),
  on: { proxyReq: fixRequestBody },
}));

app.use(createProxyMiddleware({
  target: DOCUMENT_SERVICE_URL,
  changeOrigin: true,
  cookieDomainRewrite: "",
  pathFilter: (requestPath) => {
    const pathname = requestPath.split("?")[0];
    return (
      documentPaths.has(pathname) ||
      documentItemPattern.test(pathname) ||
      documentDownloadPattern.test(pathname)
    );
  },
}));

app.use(createProxyMiddleware({
  target: TEMPLATE_SERVICE_URL,
  changeOrigin: true,
  cookieDomainRewrite: "",
  pathFilter: (requestPath) => {
    const pathname = requestPath.split("?")[0];
    return (
      templatePaths.has(pathname) ||
      templateFieldStatusPattern.test(pathname) ||
      templateGenerationPattern.test(pathname) ||
      generatedDocumentPattern.test(pathname) ||
      generatedDownloadPattern.test(pathname)
    );
  },
  on: { proxyReq: fixRequestBody },
}));

app.listen(PORT, () => {
  console.log(`API Gateway listening on port ${PORT}`);
});
