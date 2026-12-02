import { useEffect, useRef, useState } from 'react'
import { FileText, LoaderCircle, Pencil } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import AppHeader from '../components/AppHeader'
import BusinessInfoCard from '../components/BusinessInfoCard'
import GeneratedDocumentList from '../components/GeneratedDocumentList'
import GeneratedPreview from '../components/GeneratedPreview'
import Notification from '../components/Notification'
import TemplateCard from '../components/TemplateCard'
import useAuth from '../hooks/useAuth'
import { getApiErrorMessage } from '../services/api'
import { authService, extractUser } from '../services/authService'
import {
  getGeneratedDocument,
  normalizeGeneratedDocuments,
  normalizeTemplates,
  PREDEFINED_TEMPLATES,
  templateService,
} from '../services/templateService'
import './TemplatesPage.css'

const generationStatusMessages = {
  404: 'Template not found.',
  422: 'Template could not be generated with the registered business information.',
}

function firstValue(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '') || null
}

function mapBusiness(sessionUser, fallbackUser) {
  const source =
    sessionUser?.business || sessionUser?.businessInfo || sessionUser?.company || sessionUser || {}

  return {
    ownerName:
      firstValue(
        sessionUser?.fullName,
        sessionUser?.name,
        sessionUser?.ownerName,
        source.ownerName,
        source.owner,
        fallbackUser?.fullName,
        fallbackUser?.name,
      ) || 'Not provided',
    businessName: firstValue(source.businessName, source.name) || 'Not provided',
    businessType: firstValue(source.businessType) || 'Not provided',
    businessAddress: firstValue(source.businessAddress, source.address) || 'Not provided',
    panNumber: firstValue(source.panNumber, source.pan) || 'Not provided',
  }
}

export default function TemplatesPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const generatingRef = useRef(false)
  const [notice, setNotice] = useState(null)
  const [business, setBusiness] = useState(null)
  const [editUrl, setEditUrl] = useState(null)
  const [templates, setTemplates] = useState(PREDEFINED_TEMPLATES)
  const [generatedDocuments, setGeneratedDocuments] = useState([])
  const [selectedDocument, setSelectedDocument] = useState(null)
  const [isLoadingBusiness, setIsLoadingBusiness] = useState(true)
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(true)
  const [isLoadingGenerated, setIsLoadingGenerated] = useState(true)
  const [generatingId, setGeneratingId] = useState(null)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  useEffect(() => {
    let active = true

    async function loadBusiness() {
      try {
        const data = await authService.me()
        if (active) {
          setBusiness(mapBusiness(extractUser(data) || data || user, user))
          setEditUrl(
            firstValue(
              data?.links?.editBusinessInfo,
              data?.links?.businessInfo,
              data?.user?.links?.editBusinessInfo,
              data?.capabilities?.businessInfoEditUrl,
              import.meta.env.VITE_BUSINESS_INFO_EDIT_URL,
            ),
          )
        }
      } catch (error) {
        if (active) {
          setBusiness(mapBusiness(user, user))
          setNotice({
            type: 'error',
            message: getApiErrorMessage(error, 'Business information could not be loaded.'),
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

    async function loadTemplates() {
      try {
        const data = await templateService.listTemplates()
        if (active) setTemplates(normalizeTemplates(data))
      } catch {
        if (active) {
          setTemplates(PREDEFINED_TEMPLATES)
          setNotice({
            type: 'info',
            message: 'Template catalog could not be loaded. Showing predefined templates.',
          })
        }
      } finally {
        if (active) setIsLoadingTemplates(false)
      }
    }

    loadTemplates()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true

    async function loadGenerated() {
      try {
        const data = await templateService.listGenerated()
        if (active) {
          const documents = normalizeGeneratedDocuments(data)
          setGeneratedDocuments(documents)
          setSelectedDocument(documents[0] || null)
        }
      } catch (error) {
        if (active) {
          setGeneratedDocuments([])
          setSelectedDocument(null)
          setNotice({
            type: 'error',
            message: getApiErrorMessage(error, 'Generated documents could not be loaded.'),
          })
        }
      } finally {
        if (active) setIsLoadingGenerated(false)
      }
    }

    loadGenerated()
    return () => {
      active = false
    }
  }, [])

  const handleGenerate = async (template) => {
    if (generatingRef.current) return

    generatingRef.current = true
    setGeneratingId(template.id)
    setNotice(null)

    try {
      const result = await templateService.generate(template.id)
      const generated = getGeneratedDocument(result)

      if (generated) {
        setGeneratedDocuments((current) => [
          generated,
          ...current.filter((item) => item.id !== generated.id),
        ])
        setSelectedDocument(generated)
      } else {
        try {
          const refreshed = await templateService.listGenerated()
          const documents = normalizeGeneratedDocuments(refreshed)
          setGeneratedDocuments(documents)
          setSelectedDocument(documents[0] || null)
        } catch {
          setGeneratedDocuments((current) => current)
        }
      }

      setNotice({ type: 'success', message: `${template.name} generated successfully.` })
    } catch (error) {
      setNotice({
        type: 'error',
        message: getApiErrorMessage(error, 'Generation failed. Please try again.', generationStatusMessages),
      })
    } finally {
      generatingRef.current = false
      setGeneratingId(null)
    }
  }

  const handleDownload = async (document) => {
    setNotice(null)
    try {
      await templateService.download(document)
    } catch (error) {
      setNotice({
        type: 'error',
        message: getApiErrorMessage(error, 'Download failed. Please try again.'),
      })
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

  const isExternalEditUrl = /^https?:\/\//i.test(editUrl || '')

  return (
    <div className="documents-page templates-page">
      <AppHeader
        title="Generate Business Templates"
        subtitle="Create business documents from registered details."
        navTo="/documents"
        navLabel="Documents"
        navIcon={FileText}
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
            <div>
              <h2>Business Information</h2>
              <p>Registered details used to populate every template.</p>
            </div>
            {editUrl ? (
              <a
                className="templates-edit-link"
                href={editUrl}
                target={isExternalEditUrl ? '_blank' : undefined}
                rel={isExternalEditUrl ? 'noopener noreferrer' : undefined}
              >
                <Pencil size={14} aria-hidden="true" />
                Edit Business Information
              </a>
            ) : null}
          </div>
          <BusinessInfoCard
            business={business}
            loading={isLoadingBusiness}
            showOwner
            className="templates-info-grid"
          />
        </section>

        <section className="documents-section">
          <div className="documents-section__head">
            <h2>Available Templates</h2>
            <p>Choose a template to generate from your business profile.</p>
          </div>

          {isLoadingTemplates ? (
            <div className="documents-card templates-loading" role="status">
              <LoaderCircle size={20} aria-hidden="true" />
              Loading templates…
            </div>
          ) : (
            <div className="templates-grid">
              {templates.map((template) => (
                <TemplateCard
                  key={template.id}
                  template={template}
                  isGenerating={generatingId === template.id}
                  disabled={Boolean(generatingId)}
                  onGenerate={handleGenerate}
                />
              ))}
            </div>
          )}
        </section>

        <section className="documents-section">
          <div className="documents-section__head">
            <h2>Generated Templates</h2>
            <p>Documents generated separately from your uploaded originals.</p>
          </div>

          <div className="templates-generated-layout">
            <GeneratedDocumentList
              documents={generatedDocuments}
              loading={isLoadingGenerated}
              onPreview={setSelectedDocument}
              onDownload={handleDownload}
            />
            <GeneratedPreview document={selectedDocument} onDownload={handleDownload} />
          </div>
        </section>
      </main>
    </div>
  )
}
