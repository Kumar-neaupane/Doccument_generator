const router = require("express").Router();

const documentController = require("../controllers/documentController");
const authMiddleware = require("../middleware/authMiddleware");
const { uploadSingleFile } = require("../middleware/upload");

router.post(
  "/api/documents/upload",
  authMiddleware,
  uploadSingleFile,
  documentController.uploadDocument,
);

module.exports = router;
