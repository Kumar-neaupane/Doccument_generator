import { Download, FileText } from 'lucide-react'

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function statusClass(status) {
  return String(status || 'generated')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
}

export default function GeneratedPreview({ document, onDownload }) {
  if (!document) {
    return (
      <div className="documents-card templates-preview templates-preview--empty">
        <FileText size={28} aria-hidden="true" />
        <h3>No document selected</h3>
        <p>Generate or select a template to preview it here.</p>
      </div>
    )
  }

  const isPdf =
    String(document.type || '').toLowerCase().includes('pdf') ||
    String(document.previewUrl || '').toLowerCase().includes('.pdf')
  const previewSource = document.previewUrl || document.downloadUrl
  const canEmbed = Boolean(previewSource) && isPdf

  return (
    <article className="documents-card templates-preview">
      <div className="templates-preview__head">
        <h3>Document Preview</h3>
        <span className={`documents-status documents-status--${statusClass(document.status)}`}>
          {document.status}
        </span>
      </div>

      {canEmbed ? (
        <iframe
          className="templates-preview__frame"
          src={previewSource}
          title={`Preview of ${document.name}`}
        />
      ) : (
        <div className="templates-preview__placeholder">
          <FileText size={26} aria-hidden="true" />
          <p>
            Preview is available after download for this file type.
          </p>
        </div>
      )}

      <dl className="templates-preview__meta">
        <div>
          <dt>Document</dt>
          <dd title={document.name}>{document.name}</dd>
        </div>
        <div>
          <dt>Generated</dt>
          <dd>{formatDate(document.generatedAt)}</dd>
        </div>
        <div>
          <dt>File Type</dt>
          <dd>{document.type}</dd>
        </div>
      </dl>

      <button
        type="button"
        className="auth-button templates-preview__button"
        onClick={() => onDownload(document)}
      >
        <Download size={17} aria-hidden="true" />
        Download
      </button>
    </article>
  )
}
