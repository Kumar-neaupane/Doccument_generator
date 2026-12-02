import {
  Building2,
  Check,
  ClipboardList,
  Contact,
  FileCheck2,
  FileText,
  ReceiptText,
} from 'lucide-react'

const templateIcons = {
  profile: Building2,
  letterhead: FileText,
  invoice: ReceiptText,
  proposal: ClipboardList,
  agreement: FileCheck2,
  employee: Contact,
}

export default function TemplateCard({ template, isSelected, onSelect }) {
  const Icon = templateIcons[template.icon] || FileText

  return (
    <article className={`templates-card${isSelected ? ' templates-card--selected' : ''}`}>
      <div className="templates-card__preview" aria-hidden="true">
        <span className="templates-card__preview-mark">
          <Icon size={20} />
        </span>
        <span className="templates-card__preview-lines">
          <span />
          <span />
          <span />
          <span />
        </span>
        <span className="templates-card__format">
          {(template.formats?.length ? template.formats : [template.format || 'PDF']).join(' / ')}
        </span>
      </div>

      <div className="templates-card__body">
        {template.category ? (
          <span className="templates-card__category">{template.category}</span>
        ) : null}
        <h3>{template.name}</h3>
        <p>{template.description}</p>
      </div>

      <button
        type="button"
        className={`auth-button templates-card__button${
          isSelected ? ' templates-card__button--selected' : ' auth-button--secondary'
        }`}
        onClick={() => onSelect(template)}
        aria-pressed={isSelected}
      >
        {isSelected ? (
          <>
            <Check size={17} aria-hidden="true" />
            Selected
          </>
        ) : (
          'Select'
        )}
      </button>
    </article>
  )
}
