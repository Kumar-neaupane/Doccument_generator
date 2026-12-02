import { FileText, ShieldCheck, Workflow } from 'lucide-react'
import './AuthLayout.css'

const currentYear = new Date().getFullYear()

const highlights = [
  {
    icon: FileText,
    title: 'Document generation',
    description: 'Produce consistent business documents from structured records.',
  },
  {
    icon: Workflow,
    title: 'Organized workflows',
    description: 'Keep every file, template and record in one controlled workspace.',
  },
  {
    icon: ShieldCheck,
    title: 'Business-grade security',
    description: 'Protect sensitive information with role-aware access controls.',
  },
]

export default function AuthLayout({ title, subtitle, wide = false, children, footer }) {
  return (
    <main className={`auth-shell${wide ? ' auth-shell--wide' : ''}`}>
      <aside className="auth-brand" aria-label="About SecureBiz">
        <div className="auth-brand__inner">
          <div className="auth-brand__logo">
            <span className="auth-brand__mark">
              <ShieldCheck size={22} aria-hidden="true" />
            </span>
            SecureBiz
          </div>

          <div className="auth-brand__copy">
            <h2>Business documents, handled with confidence.</h2>
            <p>
              A secure workspace to manage business records and generate documents
              without the overhead.
            </p>
          </div>

          <ul className="auth-brand__list">
            {highlights.map(({ icon: Icon, title: itemTitle, description }) => (
              <li key={itemTitle}>
                <Icon size={18} aria-hidden="true" />
                <div>
                  <strong>{itemTitle}</strong>
                  <span>{description}</span>
                </div>
              </li>
            ))}
          </ul>

          <p className="auth-brand__footer">
            SecureBiz &copy; {currentYear} · Business document management
          </p>
        </div>
      </aside>

      <section className="auth-content">
        <div className="auth-content__mobile-brand">
          <span className="auth-brand__mark">
            <ShieldCheck size={20} aria-hidden="true" />
          </span>
          SecureBiz
        </div>

        <div className="auth-panel">
          <header className="auth-panel__header">
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </header>
          {children}
          {footer ? <footer className="auth-panel__footer">{footer}</footer> : null}
        </div>
      </section>
    </main>
  )
}
