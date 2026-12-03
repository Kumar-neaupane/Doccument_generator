import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Download,
  FileText,
  Info,
  LayoutTemplate,
  LoaderCircle,
  RefreshCw,
  Sparkles,
  UserRound,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import AppHeader from '../components/AppHeader'
import TemplateCard from '../components/TemplateCard'
import useAuth from '../hooks/useAuth'
import { getApiErrorMessage } from '../services/api'
import {
  businessService,
  extractBusinessProfile,
} from '../services/businessService'
import {
  normalizeGeneratedDocuments,
  normalizeTemplates,
  templateService,
} from '../services/templateService'
import './TemplatesPage.css'

export default function TemplatesPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [businessType, setBusinessType] = useState('')
  const [templates, setTemplates] = useState([])
  const [selectedTemplate, setSelectedTemplate] = useState(null)
  const [selectedFormat, setSelectedFormat] = useState('')
  const [fieldStatus, setFieldStatus] = useState(null)
  const [isLoadingFieldStatus, setIsLoadingFieldStatus] = useState(false)
  const [fieldStatusError, setFieldStatusError] = useState('')
  const [fieldStatusReloadKey, setFieldStatusReloadKey] = useState(0)
  const [isLoadingProfile, setIsLoadingProfile] = useState(true)
  const [profileMissing, setProfileMissing] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(false)
  const [templatesError, setTemplatesError] = useState('')
  const [profileReloadKey, setProfileReloadKey] = useState(0)
  const [templateReloadKey, setTemplateReloadKey] = useState(0)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [generationNotice, setGenerationNotice] = useState(null)
  const [generatedDocuments, setGeneratedDocuments] = useState([])
  const [generatedError, setGeneratedError] = useState('')
  const [generatedReloadKey, setGeneratedReloadKey] = useState(0)
  const [downloadingId, setDownloadingId] = useState(null)
  const generationInFlight = useRef(false)

  useEffect(() => {
    let active = true

    async function loadBusinessProfile() {
      setIsLoadingProfile(true)
      setIsLoadingTemplates(false)
      setBusinessType('')
      setTemplates([])
      setSelectedTemplate(null)
      setSelectedFormat('')
      setFieldStatus(null)
      setIsLoadingFieldStatus(false)
      setFieldStatusError('')
      setGenerationNotice(null)
      setProfileMissing(false)
      setProfileError('')
      setTemplatesError('')

      try {
        const data = await businessService.getMe()
        if (!active) return

        const profile = extractBusinessProfile(data)
        if (!profile) {
          setProfileError('We could not read your business profile. Please try again.')
          return
        }

        const type =
          typeof profile.businessType === 'string' ? profile.businessType.trim() : ''

        if (!type) {
          setProfileError(
            'Your business profile does not include a business type. Update your business profile before viewing recommendations.',
          )
          return
        }

        setIsLoadingTemplates(true)
        setBusinessType(type)
      } catch (error) {
        if (!active) return

        if (error?.response?.status === 404) {
          setProfileMissing(true)
        } else {
          setProfileError(
            getApiErrorMessage(error, 'We could not load your business profile.'),
          )
        }
      } finally {
        if (active) setIsLoadingProfile(false)
      }
    }

    loadBusinessProfile()
    return () => {
      active = false
    }
  }, [profileReloadKey])

  useEffect(() => {
    if (!businessType) return undefined

    let active = true

    async function loadTemplates() {
      setIsLoadingTemplates(true)
      setTemplatesError('')

      try {
        const data = await templateService.listTemplates({ businessType })
        if (!active) return

        const nextTemplates = normalizeTemplates(data)
        setTemplates(nextTemplates)
        setSelectedTemplate((current) =>
          current
            ? nextTemplates.find((template) => template.id === current.id) || null
            : null,
        )
      } catch (error) {
        if (!active) return
        setTemplates([])
        setSelectedTemplate(null)
        setTemplatesError(
          getApiErrorMessage(error, 'We could not load template recommendations.'),
        )
      } finally {
        if (active) setIsLoadingTemplates(false)
      }
    }

    loadTemplates()
    return () => {
      active = false
    }
  }, [businessType, templateReloadKey])

  useEffect(() => {
    let active = true

    async function loadGeneratedDocuments() {
      setGeneratedError('')
      try {
        const data = await templateService.listGenerated()
        if (active) setGeneratedDocuments(normalizeGeneratedDocuments(data))
      } catch (error) {
        if (!active) return
        setGeneratedDocuments([])
        setGeneratedError(
          getApiErrorMessage(error, 'We could not load your generated documents.'),
        )
      }
    }

    loadGeneratedDocuments()
    return () => {
      active = false
    }
  }, [generatedReloadKey])

  useEffect(() => {
    if (!selectedTemplate?.id) return undefined

    let active = true

    async function loadFieldStatus() {
      setIsLoadingFieldStatus(true)
      setFieldStatusError('')
      setFieldStatus(null)

      try {
        const data = await templateService.getFieldStatus(selectedTemplate.id)
        if (active) setFieldStatus(data)
      } catch (error) {
        if (!active) return
        setFieldStatusError(
          getApiErrorMessage(
            error,
            'We could not check your business details for this template.',
          ),
        )
      } finally {
        if (active) setIsLoadingFieldStatus(false)
      }
    }

    loadFieldStatus()
    return () => {
      active = false
    }
  }, [selectedTemplate?.id, fieldStatusReloadKey])

  const handleSelectTemplate = (template) => {
    setSelectedTemplate(template)
    setSelectedFormat(
      template.formats?.includes(template.format)
        ? template.format
        : template.formats?.[0] || template.format || 'PDF',
    )
    setFieldStatus(null)
    setFieldStatusError('')
    setGenerationNotice(null)
  }

  const handleRetryProfile = () => {
    setProfileReloadKey((value) => value + 1)
  }

  const handleRetryTemplates = () => {
    setTemplateReloadKey((value) => value + 1)
  }

  const handleRetryFieldStatus = () => {
    setFieldStatusReloadKey((value) => value + 1)
  }

  const missingFieldLabels = (fieldStatus?.missingFields || []).map((field) => {
    const match = fieldStatus?.fields?.find((item) => item.field === field)
    return match?.label || field
  })

  const generationMissingFieldLabels = (generationNotice?.missingFields || []).map((field) => {
    const match = fieldStatus?.fields?.find((item) => item.field === field)
    return match?.label || field
  })

  const handleGenerate = async () => {
    if (!selectedTemplate || !selectedFormat || generationInFlight.current) return

    generationInFlight.current = true
    setGenerationNotice(null)
    setIsGenerating(true)

    try {
      const generated = await templateService.generate(selectedTemplate.id, selectedFormat)
      setGenerationNotice({
        type: 'success',
        message: 'Document generated and saved to your SecureBiz account.',
        fileName: generated.document.fileName,
        format: generated.document.format,
      })
      setGeneratedReloadKey((value) => value + 1)
    } catch (error) {
      setGenerationNotice({
        type: 'error',
        message: getApiErrorMessage(
          error,
          'We could not generate this document. Please try again.',
        ),
        missingFields: Array.isArray(error?.response?.data?.missingFields)
          ? error.response.data.missingFields
          : [],
      })
    } finally {
      generationInFlight.current = false
      setIsGenerating(false)
    }
  }

  const latestGenerated = generatedDocuments.find(
    (document) =>
      document.templateName === selectedTemplate?.name &&
      (document.format || document.type) === selectedFormat,
  )

  const handleDownload = async (document) => {
    if (!document?.id || downloadingId) return
    setDownloadingId(document.id)
    try {
      await templateService.download(document)
    } catch (error) {
      setGenerationNotice({
        type: 'error',
        message: getApiErrorMessage(error, 'The document could not be downloaded.'),
      })
    } finally {
      setDownloadingId(null)
    }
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
    <div className="documents-page templates-page">
      <AppHeader
        title="Templates"
        subtitle="Choose a template for your business documents."
        navTo="/documents"
        navLabel="Documents"
        navIcon={FileText}
        secondaryNavTo="/profile"
        secondaryNavLabel="Business Profile"
        secondaryNavIcon={UserRound}
        user={user}
        onLogout={handleLogout}
        isLoggingOut={isLoggingOut}
      />

      <main className="documents-main">
        <section className="documents-section">
          <div className="documents-section__head">
            <div>
              <h2>Available Templates</h2>
              <p>Select one template to prepare a business document.</p>
            </div>
            <span className="templates-coming-soon">
              <Sparkles size={14} aria-hidden="true" />
              PDF / DOCX generation
            </span>
          </div>

          {businessType ? (
            <div className="templates-future-note">
              <Info size={17} aria-hidden="true" />
              <p>
                Templates are recommended for your registered business type:{' '}
                <strong>{businessType}</strong>. Generated files are saved to your
                SecureBiz account.
              </p>
            </div>
          ) : null}

          {isLoadingProfile ? (
            <div className="templates-status" role="status">
              <LoaderCircle
                className="templates-spinner"
                size={26}
                aria-hidden="true"
              />
              <p>Loading your business profile...</p>
            </div>
          ) : profileMissing ? (
            <div className="templates-status templates-status--notice">
              <Building2 size={26} aria-hidden="true" />
              <p>
                No registered business profile was found. Register your business
                before receiving business-specific template recommendations.
              </p>
              <button
                type="button"
                className="auth-button auth-button--secondary templates-retry-button"
                onClick={handleRetryProfile}
              >
                <RefreshCw size={16} aria-hidden="true" />
                Check Again
              </button>
            </div>
          ) : profileError ? (
            <div className="templates-status templates-status--error" role="alert">
              <Info size={26} aria-hidden="true" />
              <p>{profileError}</p>
              <button
                type="button"
                className="auth-button auth-button--secondary templates-retry-button"
                onClick={handleRetryProfile}
              >
                <RefreshCw size={16} aria-hidden="true" />
                Try Again
              </button>
            </div>
          ) : isLoadingTemplates ? (
            <div className="templates-status" role="status">
              <LoaderCircle
                className="templates-spinner"
                size={26}
                aria-hidden="true"
              />
              <p>Loading templates for {businessType} businesses...</p>
            </div>
          ) : templatesError ? (
            <div className="templates-status templates-status--error" role="alert">
              <Info size={26} aria-hidden="true" />
              <p>{templatesError}</p>
              <button
                type="button"
                className="auth-button auth-button--secondary templates-retry-button"
                onClick={handleRetryTemplates}
              >
                <RefreshCw size={16} aria-hidden="true" />
                Try Again
              </button>
            </div>
          ) : templates.length ? (
            <div className="templates-grid">
              {templates.map((template) => (
                <TemplateCard
                  key={template.id}
                  template={template}
                  isSelected={selectedTemplate?.id === template.id}
                  onSelect={handleSelectTemplate}
                />
              ))}
            </div>
          ) : (
            <div className="templates-status">
              <LayoutTemplate size={26} aria-hidden="true" />
              <p>
                No active templates are currently available for {businessType}{' '}
                businesses.
              </p>
              <button
                type="button"
                className="auth-button auth-button--secondary templates-retry-button"
                onClick={handleRetryTemplates}
              >
                <RefreshCw size={16} aria-hidden="true" />
                Check Again
              </button>
            </div>
          )}
        </section>

        <section className="documents-section">
          <div className="documents-section__head">
            <div>
              <h2>Generated Documents</h2>
              <p>PDF and DOCX files saved for your account.</p>
            </div>
          </div>
          {generatedError ? (
            <div className="templates-status" role="alert">
              <AlertCircle size={22} aria-hidden="true" />
              <p>{generatedError}</p>
            </div>
          ) : generatedDocuments.length ? (
            <ul className="templates-generated-list">
              {generatedDocuments.map((document) => (
                <li key={document.id}>
                  <div>
                    <strong>{document.name}</strong>
                    <span>
                      {(document.format || document.type || 'FILE').toString().toUpperCase()}
                      {document.generatedAt
                        ? ` · ${new Date(document.generatedAt).toLocaleString()}`
                        : ''}
                      {document.status ? ` · ${document.status}` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="auth-button auth-button--secondary templates-action-button"
                    disabled={downloadingId === document.id}
                    onClick={() => handleDownload(document)}
                  >
                    <Download size={16} aria-hidden="true" />
                    {downloadingId === document.id ? 'Downloading...' : 'Download'}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="templates-selection__hint">No generated documents yet.</p>
          )}
        </section>

        {selectedTemplate ? (
          <section className="documents-section">
            <div className="documents-section__head">
              <div>
                <h2>Selected Template</h2>
                <p>One template can be prepared at a time.</p>
              </div>
            </div>

            <div className="documents-card templates-selection">
              <div className="templates-selection__summary">
                <span className="templates-selection__icon">
                  <LayoutTemplate size={22} aria-hidden="true" />
                </span>
                <div className="templates-selection__details">
                  <h3>{selectedTemplate.name}</h3>
                  <p>{selectedTemplate.description}</p>
                </div>
                {selectedTemplate.formats?.length > 1 ? (
                  <label className="templates-format-control">
                    <span>Format</span>
                    <select
                      value={selectedFormat}
                      onChange={(event) => setSelectedFormat(event.target.value)}
                    >
                      {selectedTemplate.formats.map((format) => (
                        <option key={format} value={format}>
                          {format}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <span className="templates-selection__format">
                    {selectedFormat || selectedTemplate.format || 'PDF'}
                  </span>
                )}
              </div>

              <div className="templates-field-check">
                {selectedTemplate.generationSupported === false ? (
                  <div className="templates-field-check__status">
                    <Info size={18} aria-hidden="true" />
                    Document generation is not available for this template yet.
                  </div>
                ) : isLoadingFieldStatus ? (
                  <div className="templates-field-check__status" role="status">
                    <LoaderCircle
                      className="templates-spinner"
                      size={18}
                      aria-hidden="true"
                    />
                    Checking your business details...
                  </div>
                ) : fieldStatusError ? (
                  <div
                    className="templates-field-check__status templates-field-check__status--error"
                    role="alert"
                  >
                    <AlertCircle size={18} aria-hidden="true" />
                    <span>{fieldStatusError}</span>
                    <button
                      type="button"
                      className="auth-button auth-button--secondary templates-field-check__retry"
                      onClick={handleRetryFieldStatus}
                    >
                      <RefreshCw size={15} aria-hidden="true" />
                      Try Again
                    </button>
                  </div>
                ) : fieldStatus?.missingFields?.length ? (
                  <div className="templates-field-check--missing">
                    <div className="templates-field-check__head">
                      <AlertCircle size={19} aria-hidden="true" />
                      <div>
                        <strong>Complete your business profile</strong>
                        <p>
                          These required details are missing for this template:
                        </p>
                      </div>
                    </div>
                    <ul className="templates-field-check__list">
                      {missingFieldLabels.map((label) => (
                        <li key={label}>{label}</li>
                      ))}
                    </ul>
                    <Link className="auth-button templates-profile-link" to="/profile">
                      <UserRound size={16} aria-hidden="true" />
                      Go to Business Profile
                    </Link>
                  </div>
                ) : fieldStatus?.isComplete ? (
                  <div className="templates-field-check__status templates-field-check__status--complete">
                    <CheckCircle2 size={18} aria-hidden="true" />
                    All required business details are available for this template.
                  </div>
                ) : null}
              </div>

              {generationNotice ? (
                <div
                  className={`templates-generation-notice templates-generation-notice--${generationNotice.type}`}
                  role={generationNotice.type === 'error' ? 'alert' : 'status'}
                >
                  <p>{generationNotice.message}</p>
                  {generationNotice.fileName ? (
                    <p>
                      <strong>{generationNotice.fileName}</strong>
                      {generationNotice.format ? ` · ${generationNotice.format}` : ''}
                    </p>
                  ) : null}
                  {generationMissingFieldLabels.length ? (
                    <>
                      <ul className="templates-field-check__list">
                        {generationMissingFieldLabels.map((label) => (
                          <li key={label}>{label}</li>
                        ))}
                      </ul>
                      <Link className="auth-button templates-profile-link" to="/profile">
                        <UserRound size={16} aria-hidden="true" />
                        Complete Business Profile
                      </Link>
                    </>
                  ) : null}
                </div>
              ) : null}

              <div className="templates-selection__actions">
                <p className="templates-selection__hint">
                  <Info size={15} aria-hidden="true" />
                  Generated files are saved to your SecureBiz account and can be downloaded
                  below.
                </p>
                <div className="templates-selection__buttons">
                  <button
                    type="button"
                    className="auth-button templates-action-button"
                    onClick={handleGenerate}
                    disabled={
                      !selectedTemplate.generationSupported ||
                      isGenerating ||
                      isLoadingFieldStatus ||
                      Boolean(fieldStatus?.missingFields?.length)
                    }
                  >
                    {isGenerating ? (
                      <>
                        <LoaderCircle className="templates-spinner" size={17} aria-hidden="true" />
                        Generating...
                      </>
                    ) : (
                      <>
                        <Sparkles size={17} aria-hidden="true" />
                        Generate Now
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="auth-button auth-button--secondary templates-action-button"
                    disabled={!latestGenerated || Boolean(downloadingId)}
                    title={latestGenerated ? 'Download the latest generated file' : 'Generate a document first'}
                    onClick={() => handleDownload(latestGenerated)}
                  >
                    <Download size={17} aria-hidden="true" />
                    {downloadingId && latestGenerated?.id === downloadingId
                      ? 'Downloading...'
                      : 'Download'}
                  </button>
                </div>
              </div>
            </div>
          </section>
        ) : null}
      </main>
    </div>
  )
}
