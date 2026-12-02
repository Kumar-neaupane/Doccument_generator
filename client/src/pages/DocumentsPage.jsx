import { useEffect, useRef, useState } from 'react'
import { FileText, LayoutTemplate, LoaderCircle, UserRound, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import AppHeader from '../components/AppHeader'
import BusinessInfoCard from '../components/BusinessInfoCard'
import DocumentList from '../components/DocumentList'
import FileDropzone from '../components/FileDropzone'
import Notification from '../components/Notification'
import useAuth from '../hooks/useAuth'
import { getApiErrorMessage } from '../services/api'
import { businessService } from '../services/businessService'
import {
  documentService,
  formatBytes,
  getUploadedDocument,
  MAX_UPLOAD_BYTES,
  normalizeDocuments,
  validateDocumentFile,
} from '../services/documentService'
import './DocumentsPage.css'

const uploadStatusMessages = {
  413: `File is too large. Maximum size is ${formatBytes(MAX_UPLOAD_BYTES)}.`,
  415: 'Only PDF, DOC and DOCX files are allowed.',
}

function pick(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '') || null
}

function mapBusiness(sessionUser) {
  const source =
    sessionUser?.business || sessionUser?.businessInfo || sessionUser?.company || sessionUser || {}

  return {
    businessName: pick(source.businessName, source.name) || 'Not provided',
    businessType: pick(source.businessType) || 'Not provided',
    businessAddress: pick(source.businessAddress, source.address) || 'Not provided',
    panNumber: pick(source.panNumber, source.pan) || 'Not provided',
  }
}

export default function DocumentsPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [notice, setNotice] = useState(null)
  const [business, setBusiness] = useState(null)
  const [documents, setDocuments] = useState([])
  const [isLoadingBusiness, setIsLoadingBusiness] = useState(true)
  const [isLoadingDocuments, setIsLoadingDocuments] = useState(true)
  const [selectedFile, setSelectedFile] = useState(null)
  const [isUploading, setIsUploading] = useState(false)
  const uploadingRef = useRef(false)
  const fileInputRef = useRef(null)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [downloadingId, setDownloadingId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [documentsError, setDocumentsError] = useState(null)
  const deletingRef = useRef(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  useEffect(() => {
    let active = true

    async function loadBusiness() {
      try {
        const data = await businessService.getMe()
        const businessData = data?.business || data?.data?.business || data
        if (active) setBusiness(mapBusiness(businessData))
      } catch (error) {
        if (active) {
          setBusiness(mapBusiness(user))
          setNotice({
            type: 'error',
            message: getApiErrorMessage(
              error,
              'Business information could not be loaded.',
            ),
          })
        }
      } finally {
        if (active) setIsLoadingBusiness(false)
      }
    }

    loadBusiness()
    return () => {
      active = false
    }
  }, [user])

  useEffect(() => {
    let active = true

    async function loadDocuments() {
      try {
        const data = await documentService.list()
        if (active) {
          setDocuments(normalizeDocuments(data))
          setDocumentsError(null)
        }
      } catch (error) {
        if (active) {
          const message = getApiErrorMessage(error, 'We could not load your documents.')
          setDocuments([])
          setDocumentsError(message)
          setNotice({ type: 'error', message })
        }
      } finally {
        if (active) setIsLoadingDocuments(false)
      }
    }

    loadDocuments()
    return () => {
      active = false
    }
  }, [])

  const handleFiles = (fileList) => {
    const files = Array.from(fileList || [])
    setNotice(null)

    if (files.length > 1) {
      setSelectedFile(null)
      setNotice({ type: 'error', message: 'Only one file can be uploaded at a time.' })
      return
    }

    const file = files[0]
    const validationError = validateDocumentFile(file)
    if (validationError) {
      setSelectedFile(null)
      setNotice({ type: 'error', message: validationError })
      return
    }

    setSelectedFile(file)
    setUploadProgress(0)
  }

  const handleRemoveFile = () => {
    if (uploadingRef.current) return
    setSelectedFile(null)
    setUploadProgress(0)
  }

  const handleSelectFile = () => {
    if (uploadingRef.current) return
    fileInputRef.current?.click()
  }

  const handleUpload = async () => {
    if (!selectedFile || uploadingRef.current) return

    const uploadedName = selectedFile.name
    uploadingRef.current = true
    setIsUploading(true)
    setUploadProgress(0)
    setNotice(null)

    try {
      const result = await documentService.upload(selectedFile, setUploadProgress)
      const uploaded = getUploadedDocument(result)

      if (uploaded) {
        setDocuments((current) => [
          uploaded,
          ...current.filter((item) => String(item.id) !== String(uploaded.id)),
        ])
      }

      const refreshed = await documentService.list().catch(() => null)
      if (refreshed) {
        setDocuments(normalizeDocuments(refreshed))
      }

      setUploadProgress(100)
      setSelectedFile(null)
      setNotice({ type: 'success', message: `${uploadedName} uploaded successfully.` })
    } catch (error) {
      setNotice({
        type: 'error',
        message: getApiErrorMessage(error, 'Upload failed. Please try again.', uploadStatusMessages),
      })
    } finally {
      uploadingRef.current = false
      setIsUploading(false)
    }
  }

  const handleDownload = async (document) => {
    if (downloadingId) return

    setDownloadingId(document.id)
    setNotice(null)
    try {
      await documentService.download(document)
    } catch (error) {
      setNotice({
        type: 'error',
        message: getApiErrorMessage(error, 'Download failed. Please try again.'),
      })
    } finally {
      setDownloadingId(null)
    }
  }

  const handleRetryDocuments = async () => {
    setIsLoadingDocuments(true)
    setDocumentsError(null)
    setNotice(null)

    try {
      const data = await documentService.list()
      setDocuments(normalizeDocuments(data))
    } catch (error) {
      const message = getApiErrorMessage(error, 'We could not load your documents.')
      setDocuments([])
      setDocumentsError(message)
      setNotice({ type: 'error', message })
    } finally {
      setIsLoadingDocuments(false)
    }
  }

  const handleDelete = async (document) => {
    if (deletingRef.current) return
    if (!window.confirm(`Delete "${document.name}"?`)) return

    deletingRef.current = true
    setDeletingId(document.id)
    setNotice(null)
    try {
      await documentService.remove(document.id)
      setDocuments((current) =>
        current.filter((item) => String(item.id) !== String(document.id)),
      )
      setNotice({ type: 'success', message: `${document.name} was deleted.` })
    } catch (error) {
      setNotice({
        type: 'error',
        message: getApiErrorMessage(error, 'Delete failed. Please try again.'),
      })
    } finally {
      deletingRef.current = false
      setDeletingId(null)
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

  const fileType = selectedFile?.name?.split('.').pop()?.toUpperCase() || 'FILE'

  return (
    <div className="documents-page">
      <AppHeader
        title="Documents"
        subtitle="Upload and manage your business documents."
        navTo="/templates"
        navLabel="Templates"
        navIcon={LayoutTemplate}
        secondaryNavTo="/profile"
        secondaryNavLabel="Business Profile"
        secondaryNavIcon={UserRound}
        user={user}
        onLogout={handleLogout}
        isLoggingOut={isLoggingOut}
      />

      <main className="documents-main">
        <div className="documents-notice">
          <Notification type={notice?.type} message={notice?.message} onClose={() => setNotice(null)} />
        </div>

        <section className="documents-section">
          <div className="documents-section__head">
            <h2>Upload Documents</h2>
            <p>Only PDF, DOC and DOCX files are accepted.</p>
          </div>

          <div className="documents-upload-layout">
            <FileDropzone
              onFiles={handleFiles}
              disabled={isUploading}
              inputRef={fileInputRef}
            />

            <div className="documents-card documents-selection-card">
              <h3>Selected file</h3>

              {selectedFile ? (
                <>
                  <div className="documents-selected-file">
                    <span className="documents-selected-file__icon">
                      <FileText size={18} aria-hidden="true" />
                    </span>
                    <div className="documents-selected-file__details">
                      <span className="documents-selected-file__name" title={selectedFile.name}>
                        {selectedFile.name}
                      </span>
                      <span className="documents-selected-file__meta">
                        {formatBytes(selectedFile.size)} · {selectedFile.type || fileType}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="documents-selected-file__remove"
                      onClick={handleRemoveFile}
                      disabled={isUploading}
                      aria-label={`Remove ${selectedFile.name}`}
                      title="Remove file"
                    >
                      <X size={17} aria-hidden="true" />
                    </button>
                  </div>

                  {isUploading || uploadProgress > 0 ? (
                    <div className="documents-progress">
                      <div className="documents-progress__meta">
                        <span>{isUploading ? 'Uploading…' : 'Upload complete'}</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div
                        className="documents-progress__track"
                        role="progressbar"
                        aria-valuenow={uploadProgress}
                        aria-valuemin="0"
                        aria-valuemax="100"
                      >
                        <div
                          className="documents-progress__bar"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    className="auth-button documents-upload-button"
                    onClick={handleUpload}
                    disabled={isUploading}
                  >
                    {isUploading ? (
                      <>
                        <LoaderCircle size={18} aria-hidden="true" />
                        Uploading…
                      </>
                    ) : (
                      'Upload document'
                    )}
                  </button>
                </>
              ) : (
                <div className="documents-selection-empty">
                  <FileText size={26} aria-hidden="true" />
                  <p>No file selected</p>
                  <button
                    type="button"
                    className="auth-button documents-upload-button"
                    onClick={handleSelectFile}
                    disabled={isUploading}
                  >
                    Upload document
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="documents-section">
          <div className="documents-section__head">
            <h2>Uploaded Documents</h2>
            <p>Your previously uploaded business documents.</p>
          </div>
          <DocumentList
            documents={documents}
            loading={isLoadingDocuments}
            error={documentsError}
            downloadingId={downloadingId}
            deletingId={deletingId}
            onDownload={handleDownload}
            onDelete={handleDelete}
            onRetry={handleRetryDocuments}
          />
        </section>

        <section className="documents-section">
          <div className="documents-section__head">
            <h2>Business Information</h2>
            <p>Details associated with your organization.</p>
          </div>
          <BusinessInfoCard business={business} loading={isLoadingBusiness} />
        </section>
      </main>
    </div>
  )
}
