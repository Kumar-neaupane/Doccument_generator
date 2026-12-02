const LETTERHEAD = Object.freeze({ layout: "business-letterhead" });

const TEMPLATE_DEFINITIONS = Object.freeze({
  "sole-proprietorship-letterhead": LETTERHEAD,
  "private-limited-letterhead": LETTERHEAD,
  "public-limited-letterhead": LETTERHEAD,
  "other-business-letterhead": LETTERHEAD,
});

function getTemplateDefinition(templateId) {
  return TEMPLATE_DEFINITIONS[templateId] || null;
}

module.exports = { TEMPLATE_DEFINITIONS, getTemplateDefinition };
