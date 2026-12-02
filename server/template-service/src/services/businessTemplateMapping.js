const FIELD_DEFINITIONS = Object.freeze({
  businessName: {
    profileField: "businessName",
    placeholder: "{{businessName}}",
    label: "Business Name",
  },
  businessType: {
    profileField: "businessType",
    placeholder: "{{businessType}}",
    label: "Business Type",
  },
  ownerName: {
    profileField: "ownerName",
    placeholder: "{{ownerName}}",
    label: "Owner Name",
  },
  registrationNumber: {
    profileField: "businessRegistrationNumber",
    placeholder: "{{registrationNumber}}",
    label: "Business Registration Number",
  },
  panNumber: {
    profileField: "panNumber",
    placeholder: "{{panNumber}}",
    label: "PAN Number",
  },
  businessAddress: {
    profileField: "businessAddress",
    placeholder: "{{businessAddress}}",
    label: "Business Address",
  },
  contactNumber: {
    profileField: "contactNumber",
    placeholder: "{{contactNumber}}",
    label: "Contact Number",
  },
  email: {
    profileField: "email",
    placeholder: "{{email}}",
    label: "Business Email",
  },
});

const TEMPLATE_FIELD_KEYS = Object.freeze(Object.keys(FIELD_DEFINITIONS));

function normalizeValue(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

function mapBusinessProfileToTemplateData(business) {
  return TEMPLATE_FIELD_KEYS.reduce((data, field) => {
    const definition = FIELD_DEFINITIONS[field];
    data[field] = normalizeValue(business?.[definition.profileField]);
    return data;
  }, {});
}

function selectTemplateFields(fields) {
  if (!Array.isArray(fields)) return [];
  return fields.filter(
    (field, index) =>
      typeof field === "string" &&
      Boolean(FIELD_DEFINITIONS[field]) &&
      fields.indexOf(field) === index,
  );
}

function evaluateTemplateFields(template, business) {
  const availableFields = selectTemplateFields(template?.availableFields);
  const requiredFields = selectTemplateFields(template?.requiredFields).filter((field) =>
    availableFields.includes(field),
  );
  const data = mapBusinessProfileToTemplateData(business);

  const fields = availableFields.map((field) => {
    const definition = FIELD_DEFINITIONS[field];
    const available = data[field] !== null;

    return {
      field,
      label: definition.label,
      placeholder: definition.placeholder,
      profileField: definition.profileField,
      required: requiredFields.includes(field),
      available,
    };
  });

  const presentFields = fields
    .filter((field) => field.available)
    .map((field) => field.field);
  const missingFields = fields
    .filter((field) => field.required && !field.available)
    .map((field) => field.field);

  return {
    templateId: template?.id ?? null,
    templateName: template?.name ?? null,
    requiredFields,
    availableFields: presentFields,
    missingFields,
    fields,
    isComplete: missingFields.length === 0,
  };
}

module.exports = {
  FIELD_DEFINITIONS,
  TEMPLATE_FIELD_KEYS,
  mapBusinessProfileToTemplateData,
  evaluateTemplateFields,
};
