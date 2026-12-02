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

const BUSINESS_SERVICE_URL =
  process.env.BUSINESS_SERVICE_URL || "http://localhost:5002";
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
  res.setHeader("Content-Type", getContentType(format));
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Cache-Control", "private, no-store");
  return res.status(200).send(file);
}

module.exports = {
  listTemplates,
  getTemplateFieldStatus,
  generateTemplate,
};
