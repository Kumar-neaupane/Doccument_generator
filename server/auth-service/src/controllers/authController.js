const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const authMiddleware = require("../middleware/authMiddleware");

const COOKIE_NAME = authMiddleware.COOKIE_NAME;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
const PAN_PATTERN = /^[A-Z0-9]{9,10}$/;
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
  businessEmail: "Business email",
};

const isBlank = (value) => !String(value ?? "").trim();

function optionalText(value) {
  const text = String(value ?? "").trim();
  return text || null;
}

function isValidContactNumber(value) {
  if (!value) return true;
  const digits = value.replace(/\D/g, "");
  return CONTACT_PATTERN.test(value) && digits.length >= 7 && digits.length <= 15;
}

function serializeUser(user) {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function getMaxAge() {
  const value = process.env.JWT_EXPIRES_IN || "7d";
  const match = value.match(/^(\d+)([smhd])$/);
  const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };

  if (!match) return 7 * 24 * 60 * 60 * 1000;
  return Number(match[1]) * multipliers[match[2]];
}

function getCookieOptions() {
  const production = process.env.NODE_ENV === "production";

  return {
    httpOnly: true,
    sameSite: production ? "none" : "lax",
    secure: production,
    path: "/",
    maxAge: getMaxAge(),
  };
}

function validateRegistration(body) {
  const errors = {};
  const fullName = String(body.fullName ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const businessName = String(body.businessName ?? "").trim();
  const businessType = String(body.businessType ?? "").trim();
  const businessAddress = String(body.businessAddress ?? "").trim();
  const panNumber = String(body.panNumber ?? "").trim().toUpperCase();
  const ownerName = optionalText(body.ownerName);
  const businessRegistrationNumber = optionalText(body.businessRegistrationNumber);
  const contactNumber = optionalText(body.contactNumber);
  const businessEmail = optionalText(body.businessEmail)?.toLowerCase() || null;

  if (isBlank(fullName)) errors.fullName = "Full name is required.";
  else if (fullName.length < 2) errors.fullName = "Full name must be at least 2 characters.";

  if (isBlank(email)) errors.email = "Email address is required.";
  else if (!EMAIL_PATTERN.test(email)) errors.email = "Enter a valid email address.";

  if (isBlank(password)) errors.password = "Password is required.";
  else if (!PASSWORD_PATTERN.test(password)) {
    errors.password = "Password must be at least 8 characters and include a letter and a number.";
  }

  if (isBlank(businessName)) errors.businessName = "Business name is required.";

  if (isBlank(businessType)) errors.businessType = "Business type is required.";
  else if (!BUSINESS_TYPES.has(businessType)) errors.businessType = "Select a valid business type.";

  if (isBlank(businessAddress)) errors.businessAddress = "Business address is required.";

  if (isBlank(panNumber)) errors.panNumber = "PAN number is required.";
  else if (!PAN_PATTERN.test(panNumber)) errors.panNumber = "Enter a valid PAN number.";

  if (ownerName && ownerName.length > 150) {
    errors.ownerName = "Owner name must be 150 characters or fewer.";
  }

  if (businessRegistrationNumber && businessRegistrationNumber.length > 100) {
    errors.businessRegistrationNumber =
      "Business registration number must be 100 characters or fewer.";
  }

  if (contactNumber && contactNumber.length > 30) {
    errors.contactNumber = "Contact number must be 30 characters or fewer.";
  } else if (!isValidContactNumber(contactNumber)) {
    errors.contactNumber = "Enter a valid contact number (7 to 15 digits).";
  }

  if (businessEmail && businessEmail.length > 254) {
    errors.businessEmail = "Business email must be 254 characters or fewer.";
  } else if (businessEmail && !EMAIL_PATTERN.test(businessEmail)) {
    errors.businessEmail = "Enter a valid business email address.";
  }

  for (const [field, label] of Object.entries(OPTIONAL_TEXT_FIELDS)) {
    const value = body[field];
    if (value !== undefined && value !== null && typeof value !== "string") {
      errors[field] = `${label} must be text.`;
    }
  }

  return errors;
}

function firstValidationMessage(errors) {
  return Object.values(errors)[0] || "Please check the information you entered.";
}

async function createBusinessRecord(userId, body) {
  const businessHostport = String(process.env.BUSINESS_SERVICE_HOSTPORT || "").trim();
  const baseUrl =
    String(process.env.BUSINESS_SERVICE_URL || "").trim() ||
    (businessHostport ? `http://${businessHostport}` : "http://localhost:5002");
  const token = jwt.sign(
    { type: "service", purpose: "business-create" },
    process.env.JWT_SECRET,
    { expiresIn: "5m" },
  );

  const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/internal/businesses`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      userId,
      businessName: String(body.businessName).trim(),
      businessType: String(body.businessType).trim(),
      businessAddress: String(body.businessAddress).trim(),
      panNumber: String(body.panNumber).trim().toUpperCase(),
      ownerName: optionalText(body.ownerName),
      businessRegistrationNumber: optionalText(body.businessRegistrationNumber),
      contactNumber: optionalText(body.contactNumber),
      email: optionalText(body.businessEmail)?.toLowerCase() || null,
    }),
  });

  if (!response.ok) {
    throw new Error("Business service rejected the request");
  }
}

const register = async (req, res) => {
  const body = req.body || {};
  const errors = validateRegistration(body);

  if (Object.keys(errors).length) {
    return res.status(422).json({
      success: false,
      message: firstValidationMessage(errors),
      errors,
    });
  }

  const email = String(body.email).trim().toLowerCase();

  try {
    const existingUser = await User.exists({ email });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    const passwordHash = await bcrypt.hash(String(body.password), 10);
    const user = await User.create({
      fullName: String(body.fullName).trim(),
      email,
      password: passwordHash,
    });

    try {
      await createBusinessRecord(user._id.toString(), body);
    } catch {
      await User.deleteOne({ _id: user._id }).catch(() => null);
      return res.status(502).json({
        success: false,
        message: "Registration could not be completed. Please try again.",
      });
    }

    return res.status(201).json({
      success: true,
      message: "Account created successfully.",
      user: serializeUser(user),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Registration failed. Please try again.",
    });
  }
};

const login = async (req, res) => {
  const body = req.body || {};
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");

  if (isBlank(email) || isBlank(password)) {
    return res.status(400).json({
      success: false,
      message: "Email and password are required.",
    });
  }

  try {
    const user = await User.findOne({ email }).select("+password");
    const passwordMatches = user ? await bcrypt.compare(password, user.password) : false;

    if (!user || !passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const token = jwt.sign(
      {
        id: user._id.toString(),
        email: user.email,
        fullName: user.fullName,
        type: "access",
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || "7d" },
    );

    res.cookie(COOKIE_NAME, token, getCookieOptions());

    return res.status(200).json({
      success: true,
      message: "Signed in successfully.",
      user: serializeUser(user),
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Sign in failed. Please try again.",
    });
  }
};

const me = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Authentication is no longer valid.",
      });
    }

    return res.status(200).json({
      success: true,
      user: serializeUser(user),
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Could not load your profile.",
    });
  }
};

const logout = (req, res) => {
  const options = getCookieOptions();
  delete options.maxAge;

  res.clearCookie(COOKIE_NAME, options);

  return res.status(200).json({
    success: true,
    message: "Signed out successfully.",
  });
};

module.exports = { register, login, me, logout };
