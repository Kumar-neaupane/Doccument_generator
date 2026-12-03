const mongoose = require("mongoose");

const {
  SUPPORTED_BUSINESS_TYPES,
  BUSINESS_TYPE_ALIASES,
  TEMPLATE_CATEGORIES,
  TEMPLATES,
} = require("../data/templateCatalogue");
const { getTemplateDefinition } = require("../data/templateDefinitions");
const {
  evaluateTemplateFields,
  mapBusinessProfileToTemplateData,
} = require("../services/businessTemplateMapping");
const {
  createDownloadFilename,
  generateDocument,
  getContentType,
  getSupportedFormats,
} = require("../services/documentGenerationService");
const generatedDocumentStorage = require("../services/generatedDocumentStorage");
const emailNotificationService = require("../services/emailNotificationService");

const BUSINESS_SERVICE_HOSTPORT = String(process.env.BUSINESS_SERVICE_HOSTPORT || "").trim();
const BUSINESS_SERVICE_URL =
  String(process.env.BUSINESS_SERVICE_URL || "").trim() ||
  (BUSINESS_SERVICE_HOSTPORT ? `http://${BUSINESS_SERVICE_HOSTPORT}` : "http://localhost:5002");
const allowedQueryParameters = new Set(["businessType", "category"]);

function readSingleValue(value) {
  if (value === undefined) return { provided: false };
  if (typeof value !== "string" || !value.trim()) return { invalid: true };
  return { provided: true, value: value.trim() };
}

function resolveBusinessType(value) {
  const normalized = value.toLowerCase();
  const canonical = SUPPORTED_BUSINESS_TYPES.find(
    (businessType) => businessType.toLowerCase() === normalized,
  );

  return canonical || BUSINESS_TYPE_ALIASES[normalized] || null;
}

function resolveCategory(value) {
  const normalized = value.toLowerCase();
  return (
    TEMPLATE_CATEGORIES.find((category) => category.toLowerCase() === normalized) || null
  );
}

function toPublicTemplate(template) {
  const { isActive, ...publicTemplate } = template;
  return {
    ...publicTemplate,
    generationSupported: Boolean(getTemplateDefinition(template.id)),
  };
}

async function loadBusinessProfile(req) {
  const response = await fetch(
    `${BUSINESS_SERVICE_URL.replace(/\/+$/, "")}/api/businesses/me`,
    {
      headers: {
        Accept: "application/json",
        Cookie: req.headers.cookie || "",
      },
      signal: AbortSignal.timeout(5000),
    },
  );

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  return { status: response.status, body };
}

function listTemplates(req, res) {
  const unsupportedParameters = Object.keys(req.query).filter(
    (key) => !allowedQueryParameters.has(key),
  );

  if (unsupportedParameters.length) {
    return res.status(400).json({
      success: false,
      message: `Unsupported query parameter: ${unsupportedParameters[0]}.`,
    });
  }

  const businessTypeParam = readSingleValue(req.query.businessType);
  const categoryParam = readSingleValue(req.query.category);

  if (businessTypeParam.invalid) {
    return res.status(400).json({
      success: false,
      message: "Business type must be a single non-empty value.",
    });
  }

  if (categoryParam.invalid) {
    return res.status(400).json({
      success: false,
      message: "Category must be a single non-empty value.",
    });
  }

  const businessType = businessTypeParam.provided
    ? resolveBusinessType(businessTypeParam.value)
    : null;
  const category = categoryParam.provided
    ? resolveCategory(categoryParam.value)
    : null;

  if (businessTypeParam.provided && !businessType) {
    return res.status(400).json({
      success: false,
      message: "Select a valid business type.",
      supportedBusinessTypes: SUPPORTED_BUSINESS_TYPES,
    });
  }

  if (categoryParam.provided && !category) {
    return res.status(400).json({
      success: false,
      message: "Select a valid template category.",
      supportedCategories: TEMPLATE_CATEGORIES,
    });
  }

  let templates = TEMPLATES.filter((template) => template.isActive);

  if (businessType) {
    templates = templates.filter((template) =>
      template.businessTypes.includes(businessType),
    );
  }

  if (category) {
    templates = templates.filter((template) => template.category === category);
  }

  return res.status(200).json({
    success: true,
    total: templates.length,
    filters: {
      businessType,
      category,
    },
    templates: templates.map(toPublicTemplate),
  });
}

async function getTemplateFieldStatus(req, res) {
  const template = TEMPLATES.find(
    (item) => item.id === req.params.templateId && item.isActive,
  );

  if (!template) {
    return res.status(404).json({
      success: false,
      message: "Template not found.",
    });
  }

  let profileResponse;
  try {
    profileResponse = await loadBusinessProfile(req);
  } catch {
    return res.status(502).json({
      success: false,
      message: "Business information could not be loaded.",
    });
  }

  if (profileResponse.status === 401) {
    return res.status(401).json({
      success: false,
      message: "Authentication is invalid or expired.",
    });
  }

  if (profileResponse.status === 404) {
    return res.status(404).json({
      success: false,
      message: "Business information not found.",
    });
  }

  if (
    profileResponse.status !== 200 ||
    !profileResponse.body?.business ||
    typeof profileResponse.body.business !== "object"
  ) {
    return res.status(502).json({
      success: false,
      message: "Business information could not be loaded.",
    });
  }

  return res.status(200).json({
    success: true,
    ...evaluateTemplateFields(template, profileResponse.body.business),
  });
}

async function generateTemplate(req, res) {
  const template = TEMPLATES.find(
    (item) => item.id === req.params.templateId && item.isActive,
  );

  if (!template) {
    return res.status(404).json({
      success: false,
      code: "TEMPLATE_NOT_FOUND",
      message: "Template not found.",
    });
  }

  if (!getTemplateDefinition(template.id)) {
    return res.status(501).json({
      success: false,
      code: "TEMPLATE_NOT_IMPLEMENTED",
      message: "Generation is not available for this template yet.",
    });
  }

  const userId = req.user?.id;
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return res.status(401).json({
      success: false,
      code: "AUTHENTICATED_USER_INVALID",
      message: "Authentication is invalid or expired.",
    });
  }

  const body = req.body ?? {};
  if (
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => key !== "format")
  ) {
    return res.status(400).json({
      success: false,
      code: "INVALID_GENERATION_OPTIONS",
      message: "Only a document format may be specified.",
    });
  }

  const rawFormat = body.format ?? template.format;
  if (typeof rawFormat !== "string" || !rawFormat.trim()) {
    return res.status(400).json({
      success: false,
      code: "INVALID_FORMAT",
      message: "Select a supported document format.",
    });
  }

  const format = rawFormat.trim().toUpperCase();
  const supportedFormats = getSupportedFormats(template);
  if (!supportedFormats.includes(format)) {
    return res.status(415).json({
      success: false,
      code: "UNSUPPORTED_FORMAT",
      message: `This template supports ${supportedFormats.join(" and ")}.`,
      supportedFormats,
    });
  }

  let profileResponse;
  try {
    profileResponse = await loadBusinessProfile(req);
  } catch {
    return res.status(502).json({
      success: false,
      code: "BUSINESS_PROFILE_UNAVAILABLE",
      message: "Business information could not be loaded.",
    });
  }

  if (profileResponse.status === 401) {
    return res.status(401).json({
      success: false,
      code: "AUTHENTICATION_INVALID",
      message: "Authentication is invalid or expired.",
    });
  }

  if (profileResponse.status === 404) {
    return res.status(404).json({
      success: false,
      code: "BUSINESS_PROFILE_NOT_FOUND",
      message: "Business information not found.",
    });
  }

  const business = profileResponse.body?.business;
  if (
    profileResponse.status !== 200 ||
    !business ||
    typeof business !== "object" ||
    Array.isArray(business)
  ) {
    return res.status(502).json({
      success: false,
      code: "BUSINESS_PROFILE_UNAVAILABLE",
      message: "Business information could not be loaded.",
    });
  }

  const businessType =
    typeof business.businessType === "string"
      ? resolveBusinessType(business.businessType.trim())
      : null;
  if (!businessType || !template.businessTypes.includes(businessType)) {
    return res.status(422).json({
      success: false,
      code: "TEMPLATE_BUSINESS_TYPE_MISMATCH",
      message: "This template is not available for your registered business type.",
    });
  }

  const fieldStatus = evaluateTemplateFields(template, business);
  if (fieldStatus.missingFields.length) {
    return res.status(422).json({
      success: false,
      code: "MISSING_REQUIRED_FIELDS",
      message: "Complete your business profile before generating this template.",
      missingFields: fieldStatus.missingFields,
      fields: fieldStatus.fields,
    });
  }

  const mappedData = mapBusinessProfileToTemplateData(business);
  let file;
  try {
    file = await generateDocument(template, format, mappedData);
  } catch {
    return res.status(500).json({
      success: false,
      code: "DOCUMENT_GENERATION_FAILED",
      message: "The document could not be generated. Please try again.",
    });
  }

  if (!Buffer.isBuffer(file) || !file.length) {
    return res.status(500).json({
      success: false,
      code: "DOCUMENT_GENERATION_FAILED",
      message: "The document could not be generated. Please try again.",
    });
  }

  const filename = createDownloadFilename(
    mappedData.businessName,
    template.name,
    format,
  );
  let document;
  try {
    document = await generatedDocumentStorage.persistGeneratedDocument({
      userId,
      templateId: template.id,
      templateName: template.name,
      businessType: business.businessType.trim(),
      format,
      fileName: filename,
      mimeType: getContentType(format),
      file,
    });
  } catch (error) {
    if (error?.code === "S3_UPLOAD_FAILED") {
      return res.status(502).json({
        success: false,
        code: error.code,
        message: "The generated document could not be saved to storage.",
      });
    }

    if (error?.code === "METADATA_SAVE_FAILED") {
      return res.status(500).json({
        success: false,
        code: error.code,
        message: "Document metadata could not be saved. The uploaded file was removed.",
      });
    }

    if (error?.code === "METADATA_SAVE_CLEANUP_FAILED") {
      return res.status(500).json({
        success: false,
        code: error.code,
        message:
          "Document metadata could not be saved, and storage cleanup failed. The uploaded object may require reconciliation.",
        reconciliationRequired: true,
      });
    }

    if (error?.code === "STORAGE_CONFIGURATION_FAILED") {
      return res.status(503).json({
        success: false,
        code: error.code,
        message: "Document storage is not configured.",
      });
    }

    if (error?.code === "METADATA_MODEL_UNAVAILABLE") {
      return res.status(503).json({
        success: false,
        code: error.code,
        message: "Document metadata storage is unavailable.",
      });
    }

    console.error(
      "Generated document persistence failed:",
      typeof error?.name === "string" ? error.name : "UnknownError",
    );
    return res.status(500).json({
      success: false,
      code: "DOCUMENT_SAVE_FAILED",
      message: "The generated document could not be saved.",
    });
  }

  try {
    const notification = await emailNotificationService.sendGeneratedDocumentEmail({
      to: req.user?.email,
      userName: req.user?.fullName,
      fileName: document.fileName,
      format: document.format,
      templateName: document.templateName,
      generatedAt: document.createdAt,
    });

    if (notification?.sent) {
      console.log("Generated document notification sent.");
    }
  } catch (error) {
    console.error(
      "Generated document notification failed:",
      typeof error?.name === "string" ? error.name : "UnknownError",
    );
  }

  res.setHeader("Cache-Control", "private, no-store");
  return res.status(201).json({
    success: true,
    message: "Document generated and saved successfully.",
    document: {
      id: document._id?.toString() || document.id,
      templateId: document.templateId,
      templateName: document.templateName,
      format: document.format,
      fileName: document.fileName,
      mimeType: document.mimeType,
      size: document.size,
      createdAt: document.createdAt,
    },
  });
}

function serializeGeneratedDocument(document) {
  return {
    id: document._id?.toString() || document.id,
    templateId: document.templateId,
    templateName: document.templateName,
    format: document.format,
    fileName: document.fileName,
    name: document.fileName,
    mimeType: document.mimeType,
    type: document.format,
    status: "Generated",
    size: document.size,
    createdAt: document.createdAt,
    generatedAt: document.createdAt,
  };
}

function buildContentDisposition(fileName) {
  const name = String(fileName || "download");
  const fallback = name.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

async function findOwnedGeneratedDocument(req) {
  const GeneratedDocument = require("../models/GeneratedDocument");

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return {
      status: 404,
      body: { success: false, message: "Document not found." },
    };
  }

  const document = await GeneratedDocument.findById(req.params.id);
  if (!document) {
    return {
      status: 404,
      body: { success: false, message: "Document not found." },
    };
  }

  if (document.userId.toString() !== String(req.user.id)) {
    return {
      status: 403,
      body: { success: false, message: "You do not have access to this document." },
    };
  }

  return { document };
}

async function listGeneratedDocuments(req, res) {
  let GeneratedDocument;
  try {
    GeneratedDocument = require("../models/GeneratedDocument");
  } catch (error) {
    console.error(
      "Generated document metadata model is unavailable:",
      error?.name || "UnknownError",
    );
    return res.status(503).json({
      success: false,
      code: "METADATA_MODEL_UNAVAILABLE",
      message: "Document metadata storage is unavailable.",
    });
  }

  try {
    const documents = await GeneratedDocument.find({ userId: req.user.id })
      .sort({ createdAt: -1, _id: -1 })
      .limit(100);

    return res.status(200).json({
      success: true,
      generatedDocuments: documents.map(serializeGeneratedDocument),
    });
  } catch (error) {
    console.error("Generated document listing failed:", error?.name || "UnknownError");
    return res.status(500).json({
      success: false,
      message: "Generated documents could not be loaded.",
    });
  }
}

async function getGeneratedDocument(req, res) {
  try {
    const found = await findOwnedGeneratedDocument(req);
    if (!found.document) {
      return res.status(found.status).json(found.body);
    }

    return res.status(200).json({
      success: true,
      document: serializeGeneratedDocument(found.document),
    });
  } catch (error) {
    console.error("Generated document lookup failed:", error?.name || "UnknownError");
    return res.status(500).json({
      success: false,
      message: "The document could not be loaded.",
    });
  }
}

async function downloadGeneratedDocument(req, res) {
  let found;
  try {
    found = await findOwnedGeneratedDocument(req);
  } catch (error) {
    console.error("Generated document lookup failed:", error?.name || "UnknownError");
    return res.status(500).json({
      success: false,
      message: "The document could not be loaded.",
    });
  }

  if (!found.document) {
    return res.status(found.status).json(found.body);
  }

  let storage;
  try {
    storage = require("../config/s3");
  } catch (error) {
    console.error(
      "Template Service S3 configuration is unavailable:",
      error?.name || "UnknownError",
    );
    return res.status(503).json({
      success: false,
      code: "STORAGE_CONFIGURATION_FAILED",
      message: "Document storage is not configured.",
    });
  }

  try {
    const { GetObjectCommand } = require("@aws-sdk/client-s3");
    const result = await storage.s3Client.send(
      new GetObjectCommand({
        Bucket: found.document.bucket,
        Key: found.document.objectKey,
      }),
    );

    res.status(200);
    res.setHeader("Content-Type", found.document.mimeType);
    res.setHeader("Content-Disposition", buildContentDisposition(found.document.fileName));
    res.setHeader("Cache-Control", "private, no-store");
    if (Number.isFinite(found.document.size)) {
      res.setHeader("Content-Length", String(found.document.size));
    }

    result.Body.on("error", (error) => {
      console.error("Generated document stream failed:", error?.name || "UnknownError");
      if (!res.headersSent) {
        res.status(502).json({
          success: false,
          message: "The document could not be downloaded.",
        });
      } else {
        res.destroy();
      }
    });

    return result.Body.pipe(res);
  } catch (error) {
    console.error("Generated document download failed:", error?.name || "UnknownError");
    const missing = error?.name === "NoSuchKey" || error?.$metadata?.httpStatusCode === 404;
    return res.status(missing ? 404 : 502).json({
      success: false,
      message: missing
        ? "Document not found."
        : "The document could not be downloaded.",
    });
  }
}

module.exports = {
  listTemplates,
  listGeneratedDocuments,
  getGeneratedDocument,
  downloadGeneratedDocument,
  getTemplateFieldStatus,
  generateTemplate,
};
