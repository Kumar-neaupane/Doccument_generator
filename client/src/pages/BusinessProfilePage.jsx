import { useEffect, useState } from 'react'
import {
  BadgeCheck,
  Building2,
  FileText,
  LayoutTemplate,
  LoaderCircle,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Save,
  UserRound,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import AppHeader from '../components/AppHeader'
import FormField from '../components/FormField'
import Notification from '../components/Notification'
import useAuth from '../hooks/useAuth'
import useForm from '../hooks/useForm'
import { getApiErrorMessage } from '../services/api'
import {
  businessService,
  extractBusinessProfile,
} from '../services/businessService'
import {
  BUSINESS_TYPES,
  getPanConfig,
  normalizeBusinessTypeForForm,
  toBusinessProfilePayload,
  validateBusinessProfile,
} from '../services/validation'
import './DocumentsPage.css'
import './BusinessProfilePage.css'

const initialValues = {
  businessName: '',
  businessType: '',
  businessRegistrationNumber: '',
  panNumber: '',
  businessAddress: '',
  ownerName: '',
  contactNumber: '',
  email: '',
}

function toFormValues(profile) {
  return Object.keys(initialValues).reduce((values, key) => {
    const value = profile?.[key]
    values[key] = value === undefined || value === null ? '' : String(value)
    if (key === 'businessType') values[key] = normalizeBusinessTypeForForm(value)
    return values
  }, {})
}

export default function BusinessProfilePage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const panConfig = getPanConfig()
  const [notice, setNotice] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [profileMissing, setProfileMissing] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [isSaving, setIsSaving] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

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
  } = useForm(initialValues, validateBusinessProfile)

  useEffect(() => {
    let active = true

    async function loadProfile() {
      setIsLoading(true)
      setLoadError('')
      setProfileMissing(false)
      setNotice(null)

      try {
        const data = await businessService.getMe()
        if (!active) return

        const profile = extractBusinessProfile(data)
        if (!profile) {
          setLoadError('We could not read your business profile. Please try again.')
          return
        }

        reset(toFormValues(profile))
      } catch (error) {
        if (!active) return

        if (error?.response?.status === 404) {
          setProfileMissing(true)
        } else {
          setLoadError(
            getApiErrorMessage(error, 'We could not load your business profile.'),
          )
        }
      } finally {
        if (active) setIsLoading(false)
      }
    }

    loadProfile()
    return () => {
      active = false
    }
  }, [reloadKey, reset])

  const handlePanChange = (event) => {
    setFieldValue('panNumber', event.target.value.toUpperCase())
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setNotice(null)
    touchAll()

    if (!isValid) {
      setNotice({ type: 'error', message: 'Please correct the highlighted fields.' })
      return
    }

    setIsSaving(true)
    try {
      const payload = toBusinessProfilePayload(values)
      const data = await businessService.updateMe(payload)
      const updated = extractBusinessProfile(data)
      if (!updated) {
        throw new Error('The server returned an invalid business profile.')
      }

      reset(toFormValues(updated))
      setNotice({
        type: 'success',
        message: 'Business profile updated successfully.',
      })
    } catch (error) {
      setNotice({
        type: 'error',
        message: getApiErrorMessage(
          error,
          'We could not update your business profile. Please try again.',
        ),
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleRetry = () => {
    setReloadKey((value) => value + 1)
  }

  const handleLogout = async () => {
    setIsLoggingOut(true)
    await logout()
    navigate('/login', {
      replace: true,
      state: { notice: 'You have been signed out.', noticeType: 'success' },
    })
  }

  return (
    <div className="documents-page business-profile-page">
      <AppHeader
        title="Business Profile"
        subtitle="Manage the information used across your business documents."
        navTo="/templates"
        navLabel="Templates"
        navIcon={LayoutTemplate}
        secondaryNavTo="/documents"
        secondaryNavLabel="Documents"
        secondaryNavIcon={FileText}
        user={user}
        onLogout={handleLogout}
        isLoggingOut={isLoggingOut}
      />

      <main className="documents-main">
        <div className="documents-notice">
          <Notification
            type={notice?.type}
            message={notice?.message}
            onClose={() => setNotice(null)}
          />
        </div>

        <section className="documents-section">
          <div className="documents-section__head">
            <div>
              <h2>Business Details</h2>
              <p>
                Keep this information current so future generated documents use the
                latest saved details.
              </p>
            </div>
          </div>

          {isLoading ? (
            <div className="business-profile-status" role="status">
              <LoaderCircle
                className="business-profile-spinner"
                size={26}
                aria-hidden="true"
              />
              <p>Loading your business profile...</p>
            </div>
          ) : profileMissing ? (
            <div className="business-profile-status business-profile-status--notice">
              <Building2 size={26} aria-hidden="true" />
              <p>No registered business profile was found for this account.</p>
              <Link className="auth-button auth-button--secondary business-profile-status__action" to="/templates">
                <LayoutTemplate size={16} aria-hidden="true" />
                Back to Templates
              </Link>
            </div>
          ) : loadError ? (
            <div
              className="business-profile-status business-profile-status--error"
              role="alert"
            >
              <Building2 size={26} aria-hidden="true" />
              <p>{loadError}</p>
              <button
                type="button"
                className="auth-button auth-button--secondary business-profile-status__action"
                onClick={handleRetry}
              >
                <RefreshCw size={16} aria-hidden="true" />
                Try Again
              </button>
            </div>
          ) : (
            <form className="auth-card business-profile-card" onSubmit={handleSubmit} noValidate>
              <section className="auth-section">
                <div className="auth-section__head">
                  <h2>Business Information</h2>
                  <p>Registration and identification details for your organization.</p>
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
                    hint="Optional."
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
                </div>
              </section>

              <section className="auth-section">
                <div className="auth-section__head">
                  <h2>Owner and Contact Information</h2>
                  <p>Optional details used to fill available template placeholders.</p>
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
                    name="email"
                    type="email"
                    value={values.email}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    error={errors.email}
                    touched={touched.email}
                    icon={Mail}
                    placeholder="info@company.com"
                    autoComplete="email"
                    full
                  />
                </div>
              </section>

              <div className="auth-actions business-profile-actions">
                <button className="auth-button" type="submit" disabled={isSaving}>
                  {isSaving ? (
                    <>
                      <LoaderCircle size={18} aria-hidden="true" />
                      Saving changes...
                    </>
                  ) : (
                    <>
                      <Save size={17} aria-hidden="true" />
                      Save changes
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </section>
      </main>
    </div>
  )
}
