export const BUSINESS_TYPES = [
  'Sole Proprietorship',
  'Partnership',
  'Private Limited Company',
  'Public Limited Company',
  'Other',
]

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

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
  const panConfig = getPanConfig()
  const pan = String(values.panNumber ?? '').trim()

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

export function toRegistrationPayload(values) {
  return {
    fullName: values.fullName.trim(),
    email: values.email.trim().toLowerCase(),
    password: values.password,
    businessName: values.businessName.trim(),
    businessType: values.businessType,
    businessAddress: values.businessAddress.trim(),
    panNumber: values.panNumber.trim().toUpperCase(),
  }
}
