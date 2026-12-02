import {
  Building2,
  ClipboardList,
  Contact,
  FileCheck2,
  FileText,
  LoaderCircle,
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

export default function TemplateCard({ template, isGenerating, disabled, onGenerate }) {
  const Icon = templateIcons[template.icon] || FileText

  return (
    <article className="templates-card">
      <span className="templates-card__icon">
        <Icon size={21} aria-hidden="true" />
      </span>

      <h3>{template.name}</h3>
      <p>{template.description || 'Generate a document using your registered business details.'}</p>

      <button
        type="button"
        className="auth-button templates-card__button"
        onClick={() => onGenerate(template)}
        disabled={disabled}
      >
        {isGenerating ? (
          <>
            <LoaderCircle size={17} aria-hidden="true" />
            Generating…
          </>
        ) : (
          'Generate'
        )}
      </button>
    </article>
  )
}
