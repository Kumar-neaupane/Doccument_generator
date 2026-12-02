const mongoose = require("mongoose");

const Business = require("../models/Business");

const PAN_PATTERN = /^[A-Z0-9]{9,10}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONTACT_PATTERN = /^\+?[0-9][0-9\s().-]{5,19}$/;
const BUSINESS_TYPES = new Set([
  "Sole Proprietorship",
  "Partnership",
  "Private Limited",
  "Private Limited Company",
  "Public Limited",
  "Public Limited Company",
  "Other",
]);
const OPTIONAL_TEXT_FIELDS = {
  ownerName: "Owner name",
  businessRegistrationNumber: "Business registration number",
  contactNumber: "Contact number",
  email: "Business email",
};

const isBlank = (value) => !String(value ?? "").trim();

function optionalText(value) {
  const text = String(value ?? "").trim();
  return text || null;
}

function normalizeBusiness(body) {
  return {
    businessName: String(body.businessName ?? "").trim(),
    businessType: String(body.businessType ?? "").trim(),
    businessAddress: String(body.businessAddress ?? "").trim(),
    panNumber: String(body.panNumber ?? "").trim().toUpperCase(),
    ownerName: optionalText(body.ownerName),
    businessRegistrationNumber: optionalText(body.businessRegistrationNumber),
    contactNumber: optionalText(body.contactNumber),
    email: optionalText(body.email)?.toLowerCase() || null,
  };
}

function isValidContactNumber(value) {
  if (!value) return true;
  const digits = value.replace(/\D/g, "");
  return CONTACT_PATTERN.test(value) && digits.length >= 7 && digits.length <= 15;
}

function validateBusiness(data) {
  const errors = {};

  if (isBlank(data.businessName)) errors.businessName = "Business name is required.";

  if (isBlank(data.businessType)) errors.businessType = "Business type is required.";
  else if (!BUSINESS_TYPES.has(data.businessType)) errors.businessType = "Select a valid business type.";

  if (isBlank(data.businessAddress)) errors.businessAddress = "Business address is required.";

  if (isBlank(data.panNumber)) errors.panNumber = "PAN number is required.";
  else if (!PAN_PATTERN.test(data.panNumber)) errors.panNumber = "Enter a valid PAN number.";

  if (data.ownerName && data.ownerName.length > 150) {
    errors.ownerName = "Owner name must be 150 characters or fewer.";
  }

  if (data.businessRegistrationNumber && data.businessRegistrationNumber.length > 100) {
    errors.businessRegistrationNumber =
      "Business registration number must be 100 characters or fewer.";
  }

  if (data.contactNumber && data.contactNumber.length > 30) {
    errors.contactNumber = "Contact number must be 30 characters or fewer.";
  } else if (!isValidContactNumber(data.contactNumber)) {
    errors.contactNumber = "Enter a valid contact number (7 to 15 digits).";
  }

  if (data.email && data.email.length > 254) {
    errors.email = "Business email must be 254 characters or fewer.";
  } else if (data.email && !EMAIL_PATTERN.test(data.email)) {
    errors.email = "Enter a valid business email address.";
  }

  return errors;
}

function validateOptionalFieldTypes(body) {
  return Object.entries(OPTIONAL_TEXT_FIELDS).reduce((errors, [field, label]) => {
    const value = body[field];
    if (value !== undefined && value !== null && typeof value !== "string") {
      errors[field] = `${label} must be text.`;
    }
    return errors;
  }, {});
}

function firstValidationMessage(errors) {
  return Object.values(errors)[0] || "Please check the business information.";
}

function serializeBusiness(business) {
  return {
    id: business._id.toString(),
    userId: business.userId.toString(),
    businessName: business.businessName,
    businessType: business.businessType,
    businessAddress: business.businessAddress,
    panNumber: business.panNumber,
    ownerName: business.ownerName ?? null,
    businessRegistrationNumber: business.businessRegistrationNumber ?? null,
    contactNumber: business.contactNumber ?? null,
    email: business.email ?? null,
    createdAt: business.createdAt,
    updatedAt: business.updatedAt,
  };
}

function validationResponse(res, errors) {
  return res.status(422).json({
    success: false,
    message: firstValidationMessage(errors),
    errors,
  });
}

const createBusiness = async (req, res) => {
  const body = req.body || {};
  const userId = String(body.userId ?? "").trim();

  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return res.status(400).json({ success: false, message: "A valid user ID is required." });
  }

  const data = normalizeBusiness(body);
  const errors = validateBusiness(data);
  Object.assign(errors, validateOptionalFieldTypes(body));
  if (Object.keys(errors).length) return validationResponse(res, errors);

  try {
    const business = await Business.create({ userId, ...data });
    return res.status(201).json({
      success: true,
      message: "Business information created.",
      business: serializeBusiness(business),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Business information already exists for this user.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Business information could not be created.",
    });
  }
};

const getMyBusiness = async (req, res) => {
  try {
    const business = await Business.findOne({ userId: req.user.id });

    if (!business) {
      return res.status(404).json({
        success: false,
        message: "Business information not found.",
      });
    }

    return res.status(200).json({
      success: true,
      business: serializeBusiness(business),
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Business information could not be loaded.",
    });
  }
};

const updateMyBusiness = async (req, res) => {
  const body = req.body || {};
  const data = normalizeBusiness(body);
  const errors = validateBusiness(data);
  Object.assign(errors, validateOptionalFieldTypes(body));
  if (Object.keys(errors).length) return validationResponse(res, errors);

  try {
    const business = await Business.findOneAndUpdate(
      { userId: req.user.id },
      { $set: data },
      { new: true, runValidators: true },
    );

    if (!business) {
      return res.status(404).json({
        success: false,
        message: "Business information not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Business information updated.",
      business: serializeBusiness(business),
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Business information could not be updated.",
    });
  }
};

module.exports = { createBusiness, getMyBusiness, updateMyBusiness };
