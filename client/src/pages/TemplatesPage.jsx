import { useState } from 'react'
import { Download, FileText, Info, LayoutTemplate, Sparkles } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import AppHeader from '../components/AppHeader'
import TemplateCard from '../components/TemplateCard'
import useAuth from '../hooks/useAuth'
import { PREDEFINED_TEMPLATES } from '../services/templateService'
import './TemplatesPage.css'

export default function TemplatesPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [selectedTemplate, setSelectedTemplate] = useState(null)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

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
              Generation coming soon
            </span>
          </div>

          <div className="templates-future-note">
            <Info size={17} aria-hidden="true" />
            <p>
              Templates will use your registered business information and business type
              recommendations in a future update.
            </p>
          </div>

          <div className="templates-grid">
            {PREDEFINED_TEMPLATES.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                isSelected={selectedTemplate?.id === template.id}
                onSelect={setSelectedTemplate}
              />
            ))}
          </div>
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
                <span className="templates-selection__format">
                  {selectedTemplate.format || 'PDF'}
                </span>
              </div>

              <div className="templates-selection__actions">
                <p className="templates-selection__hint">
                  <Info size={15} aria-hidden="true" />
                  Generate Now and Download will be enabled in a future update.
                </p>
                <div className="templates-selection__buttons">
                  <button
                    type="button"
                    className="auth-button templates-action-button"
                    disabled
                    title="Coming soon"
                  >
                    <Sparkles size={17} aria-hidden="true" />
                    Generate Now
                  </button>
                  <button
                    type="button"
                    className="auth-button auth-button--secondary templates-action-button"
                    disabled
                    title="Coming soon"
                  >
                    <Download size={17} aria-hidden="true" />
                    Download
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
