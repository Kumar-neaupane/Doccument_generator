const express = require("express");

const authMiddleware = require("../middleware/authMiddleware");
const {
  listTemplates,
  listGeneratedDocuments,
  getGeneratedDocument,
  downloadGeneratedDocument,
  getTemplateFieldStatus,
  generateTemplate,
} = require("../controllers/templateController");

const router = express.Router();

router.get("/generated", authMiddleware, listGeneratedDocuments);
router.get("/generated/:id/download", authMiddleware, downloadGeneratedDocument);
router.get("/generated/:id", authMiddleware, getGeneratedDocument);
router.get("/", authMiddleware, listTemplates);
router.get("/:templateId/field-status", authMiddleware, getTemplateFieldStatus);
router.post("/:templateId/generate", authMiddleware, generateTemplate);

module.exports = router;
