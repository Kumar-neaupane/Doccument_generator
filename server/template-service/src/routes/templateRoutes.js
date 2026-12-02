const express = require("express");

const authMiddleware = require("../middleware/authMiddleware");
const {
  listTemplates,
  getTemplateFieldStatus,
  generateTemplate,
} = require("../controllers/templateController");

const router = express.Router();

router.get("/", authMiddleware, listTemplates);
router.get("/:templateId/field-status", authMiddleware, getTemplateFieldStatus);
router.post("/:templateId/generate", authMiddleware, generateTemplate);

module.exports = router;
