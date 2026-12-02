import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  LoaderCircle,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  UserRound,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import FormField from '../components/FormField'
import Notification from '../components/Notification'
import useAuth from '../hooks/useAuth'
import useForm from '../hooks/useForm'
import { getAuthErrorMessage } from '../services/authService'
import {
  BUSINESS_TYPES,
  getPanConfig,
  toRegistrationPayload,
  validateRegistration,
} from '../services/validation'

const initialValues = {
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
  businessName: '',
  businessType: '',
  businessAddress: '',
  panNumber: '',
  businessRegistrationNumber: '',
  ownerName: '',
  contactNumber: '',
  businessEmail: '',
}

const statusMessages = {
  409: 'An account with these details already exists.',
}

export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const redirectTimer = useRef(null)
  const [notice, setNotice] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const panConfig = getPanConfig()

  const {
    values,
    errors,
    touched,
    handleChange,
    handleBlur,
    setFieldValue,
    touchAll,
    reset,
    isValid,
  } = useForm(initialValues, validateRegistration)

  useEffect(
    () => () => {
      if (redirectTimer.current) window.clearTimeout(redirectTimer.current)
    },
    [],
  )

  const handleSubmit = async (event) => {
    event.preventDefault()
    setNotice(null)
    touchAll()

    if (!isValid) {
      setNotice({ type: 'error', message: 'Please correct the highlighted fields.' })
      return
    }

    setIsSubmitting(true)
    try {
      await register(toRegistrationPayload(values))
      setNotice({
        type: 'success',
        message: 'Account created successfully. Redirecting to sign in…',
      })
      reset()
      redirectTimer.current = window.setTimeout(() => {
        navigate('/login', {
          replace: true,
          state: {
            notice: 'Your account is ready. Sign in to continue.',
            noticeType: 'success',
          },
        })
      }, 1000)
    } catch (error) {
      setNotice({
        type: 'error',
        message: getAuthErrorMessage(
          error,
          'We could not create your account. Please try again.',
          statusMessages,
        ),
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handlePanChange = (event) => {
    setFieldValue('panNumber', event.target.value.toUpperCase())
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Set up your business profile to start managing documents securely."
      wide
      footer={
        <>
          Already have an account? <Link to="/login">Sign in</Link>
        </>
      }
    >
      <Notification type={notice?.type} message={notice?.message} />

      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <section className="auth-section">
          <div className="auth-section__head">
            <h2>Personal Information</h2>
            <p>Details for the account administrator.</p>
          </div>

          <div className="auth-grid">
            <FormField
              label="Full Name"
              name="fullName"
              value={values.fullName}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.fullName}
              touched={touched.fullName}
              icon={UserRound}
              placeholder="Your full name"
              autoComplete="name"
              required
            />
            <FormField
              label="Email Address"
              name="email"
              type="email"
              value={values.email}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.email}
              touched={touched.email}
              icon={Mail}
              placeholder="you@company.com"
              autoComplete="email"
              required
            />
            <FormField
              label="Password"
              name="password"
              type="password"
              value={values.password}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.password}
              touched={touched.password}
              icon={LockKeyhole}
              placeholder="At least 8 characters"
              autoComplete="new-password"
              required
            />
            <FormField
              label="Confirm Password"
              name="confirmPassword"
              type="password"
              value={values.confirmPassword}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.confirmPassword}
              touched={touched.confirmPassword}
              icon={LockKeyhole}
              placeholder="Re-enter your password"
              autoComplete="new-password"
              required
            />
          </div>
        </section>

        <section className="auth-section">
          <div className="auth-section__head">
            <h2>Business Information</h2>
            <p>Used to identify your organization on generated documents.</p>
          </div>

          <div className="auth-grid">
            <FormField
              label="Business Name"
              name="businessName"
              value={values.businessName}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.businessName}
              touched={touched.businessName}
              icon={Building2}
              placeholder="Registered business name"
              autoComplete="organization"
              required
            />
            <FormField
              label="Business Type"
              name="businessType"
              value={values.businessType}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.businessType}
              touched={touched.businessType}
              icon={Building2}
              placeholder="Select business type"
              options={BUSINESS_TYPES}
              required
            />
            <FormField
              label="Business Address"
              name="businessAddress"
              value={values.businessAddress}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.businessAddress}
              touched={touched.businessAddress}
              icon={MapPin}
              placeholder="Street, city and postal code"
              autoComplete="street-address"
              multiline
              full
              required
            />
            <FormField
              label="Business Registration Number"
              name="businessRegistrationNumber"
              value={values.businessRegistrationNumber}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.businessRegistrationNumber}
              touched={touched.businessRegistrationNumber}
              icon={BadgeCheck}
              placeholder="Official registration number"
              autoComplete="off"
              hint="Optional. You can add this later from your business profile."
            />
            <FormField
              label="PAN Number"
              name="panNumber"
              value={values.panNumber}
              onChange={handlePanChange}
              onBlur={handleBlur}
              error={errors.panNumber}
              touched={touched.panNumber}
              icon={BadgeCheck}
              placeholder={panConfig.placeholder}
              hint={panConfig.hint}
              autoComplete="off"
              required
            />
          </div>
        </section>

        <section className="auth-section">
          <div className="auth-section__head">
            <h2>Owner and Contact Information</h2>
            <p>Optional details used to fill template placeholders.</p>
          </div>

          <div className="auth-grid">
            <FormField
              label="Owner Name"
              name="ownerName"
              value={values.ownerName}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.ownerName}
              touched={touched.ownerName}
              icon={UserRound}
              placeholder="Business owner's full name"
              autoComplete="name"
            />
            <FormField
              label="Contact Number"
              name="contactNumber"
              value={values.contactNumber}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.contactNumber}
              touched={touched.contactNumber}
              icon={Phone}
              placeholder="Business contact number"
              autoComplete="tel"
              hint="Include country code if applicable."
            />
            <FormField
              label="Business Email"
              name="businessEmail"
              type="email"
              value={values.businessEmail}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.businessEmail}
              touched={touched.businessEmail}
              icon={Mail}
              placeholder="info@company.com"
              autoComplete="email"
              full
            />
          </div>
        </section>

        <div className="auth-actions">
          <button className="auth-button" type="submit" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <LoaderCircle size={18} aria-hidden="true" />
                Creating account…
              </>
            ) : (
              <>
                Create account
                <ArrowRight size={17} aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>
    </AuthLayout>
  )
}
