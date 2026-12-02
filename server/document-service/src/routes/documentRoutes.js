const router = require("express").Router();

const documentController = require("../controllers/documentController");
const authMiddleware = require("../middleware/authMiddleware");
const { uploadSingleFile } = require("../middleware/upload");

router.get("/api/documents", authMiddleware, documentController.listDocuments);

router.delete("/api/documents/:id", authMiddleware, documentController.deleteDocument);

router.get(
  "/api/documents/:id/download",
  authMiddleware,
  documentController.downloadDocument,
);

router.post(
  "/api/documents/upload",
  authMiddleware,
  uploadSingleFile,
  documentController.uploadDocument,
);

module.exports = router;
