export const BUSINESS_TYPES = [
  'Sole Proprietorship',
  'Partnership',
  'Private Limited Company',
  'Public Limited Company',
  'Other',
]

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CONTACT_PATTERN = /^\+?[0-9][0-9\s().-]{5,19}$/
const BUSINESS_TYPE_ALIASES = {
  'private limited': 'Private Limited Company',
  'public limited': 'Public Limited Company',
}

export function normalizeBusinessTypeForForm(value) {
  const type = String(value ?? '').trim()
  if (!type) return ''
  const canonical = BUSINESS_TYPES.find(
    (businessType) => businessType.toLowerCase() === type.toLowerCase(),
  )
  return canonical || BUSINESS_TYPE_ALIASES[type.toLowerCase()] || type
}

const PAN_JURISDICTIONS = {
  NP: {
    label: 'Nepal',
    pattern: /^\d{9}$/,
    hint: 'Use the 9-digit PAN issued in Nepal.',
    placeholder: '123456789',
  },
  IN: {
    label: 'India',
    pattern: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
    hint: 'Format: ABCDE1234F.',
    placeholder: 'ABCDE1234F',
  },
  US: {
    label: 'United States',
    pattern: /^\d{9}$/,
    hint: 'Use the 9-digit tax identification number.',
    placeholder: '123456789',
  },
}

const configuredJurisdiction = (
  import.meta.env.VITE_PAN_JURISDICTION || 'NP'
).toUpperCase()

const configuredPattern = (() => {
  const source = import.meta.env.VITE_PAN_PATTERN
  if (!source) return null
  try {
    return new RegExp(source)
  } catch {
    return null
  }
})()

export function getPanConfig() {
  const base = PAN_JURISDICTIONS[configuredJurisdiction] || PAN_JURISDICTIONS.NP
  return {
    jurisdiction: configuredJurisdiction in PAN_JURISDICTIONS ? configuredJurisdiction : 'NP',
    ...base,
    pattern: configuredPattern || base.pattern,
  }
}

const isBlank = (value) => !String(value ?? '').trim()

const optionalText = (value) => String(value ?? '').trim()

function isValidContactNumber(value) {
  if (!value) return true
  const digits = value.replace(/\D/g, '')
  return CONTACT_PATTERN.test(value) && digits.length >= 7 && digits.length <= 15
}

function validateOptionalBusinessDetails(values, errors, emailField = 'email') {
  const ownerName = optionalText(values.ownerName)
  const registrationNumber = optionalText(values.businessRegistrationNumber)
  const contactNumber = optionalText(values.contactNumber)
  const businessEmail = optionalText(values[emailField])

  if (ownerName.length > 150) {
    errors.ownerName = 'Owner name must be 150 characters or fewer.'
  }

  if (registrationNumber.length > 100) {
    errors.businessRegistrationNumber =
      'Business registration number must be 100 characters or fewer.'
  }

  if (contactNumber.length > 30) {
    errors.contactNumber = 'Contact number must be 30 characters or fewer.'
  } else if (!isValidContactNumber(contactNumber)) {
    errors.contactNumber = 'Enter a valid contact number (7 to 15 digits).'
  }

  if (businessEmail.length > 254) {
    errors[emailField] = 'Business email must be 254 characters or fewer.'
  } else if (businessEmail && !EMAIL_PATTERN.test(businessEmail)) {
    errors[emailField] = 'Enter a valid business email address.'
  }

  return errors
}

function validateBusinessCore(values, errors) {
  const panConfig = getPanConfig()
  const pan = optionalText(values.panNumber)

  if (isBlank(values.businessName)) {
    errors.businessName = 'Business name is required.'
  }

  if (isBlank(values.businessType)) {
    errors.businessType = 'Select a business type.'
  }

  if (isBlank(values.businessAddress)) {
    errors.businessAddress = 'Business address is required.'
  }

  if (isBlank(pan)) {
    errors.panNumber = 'PAN number is required.'
  } else if (!panConfig.pattern.test(pan) && !panConfig.pattern.test(pan.toUpperCase())) {
    errors.panNumber = `Enter a valid ${panConfig.label} PAN number. ${panConfig.hint}`
  }

  return errors
}

export function validateLogin(values) {
  const errors = {}

  if (isBlank(values.email)) {
    errors.email = 'Email address is required.'
  } else if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = 'Enter a valid email address.'
  }

  if (isBlank(values.password)) {
    errors.password = 'Password is required.'
  }

  return errors
}

export function validateRegistration(values) {
  const errors = {}

  if (isBlank(values.fullName)) {
    errors.fullName = 'Full name is required.'
  } else if (values.fullName.trim().length < 2) {
    errors.fullName = 'Enter at least 2 characters.'
  }

  if (isBlank(values.email)) {
    errors.email = 'Email address is required.'
  } else if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = 'Enter a valid email address.'
  }

  if (isBlank(values.password)) {
    errors.password = 'Password is required.'
  } else if (values.password.length < 8) {
    errors.password = 'Use at least 8 characters.'
  }

  if (isBlank(values.confirmPassword)) {
    errors.confirmPassword = 'Please confirm your password.'
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = 'Passwords do not match.'
  }

  validateBusinessCore(values, errors)
  validateOptionalBusinessDetails(values, errors, 'businessEmail')

  return errors
}

export function validateBusinessProfile(values) {
  const errors = {}

  validateBusinessCore(values, errors)
  validateOptionalBusinessDetails(values, errors, 'email')

  return errors
}

export function toBusinessProfilePayload(values) {
  return {
    businessName: values.businessName.trim(),
    businessType: values.businessType,
    businessAddress: values.businessAddress.trim(),
    panNumber: values.panNumber.trim().toUpperCase(),
    ownerName: optionalText(values.ownerName),
    businessRegistrationNumber: optionalText(values.businessRegistrationNumber),
    contactNumber: optionalText(values.contactNumber),
    email: optionalText(values.email).toLowerCase(),
  }
}

export function toRegistrationPayload(values) {
  return {
    fullName: values.fullName.trim(),
    email: values.email.trim().toLowerCase(),
    password: values.password,
    ...toBusinessProfilePayload(values),
    businessEmail: optionalText(values.businessEmail).toLowerCase(),
  }
}
