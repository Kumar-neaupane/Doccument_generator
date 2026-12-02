import { AlertCircle, Download, Inbox, LoaderCircle, Trash2 } from 'lucide-react'
import { formatBytes } from '../services/documentService'

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

function statusClass(status) {
  return String(status || 'uploaded')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
}

export default function DocumentList({
  documents,
  loading,
  error,
  downloadingId,
  deletingId,
  onDownload,
  onDelete,
  onRetry,
}) {
  if (loading) {
    return (
      <div className="documents-card documents-list-state" role="status">
        <LoaderCircle size={20} aria-hidden="true" />
        Loading documents…
      </div>
    )
  }

  if (error) {
    return (
      <div className="documents-card documents-list-state documents-list-state--error" role="alert">
        <AlertCircle size={28} aria-hidden="true" />
        <h3>Documents could not be loaded</h3>
        <p>{error}</p>
        {onRetry ? (
          <button
            type="button"
            className="auth-button documents-list-state__retry"
            onClick={onRetry}
          >
            Try again
          </button>
        ) : null}
      </div>
    )
  }

  if (!documents.length) {
    return (
      <div className="documents-card documents-list-state">
        <Inbox size={28} aria-hidden="true" />
        <h3>No documents yet</h3>
        <p>Upload a PDF, DOC or DOCX file to see it listed here.</p>
      </div>
    )
  }

  return (
    <div className="documents-card documents-table-card">
      <div className="documents-table-scroll">
        <table className="documents-table">
          <thead>
            <tr>
              <th scope="col">Document Name</th>
              <th scope="col">File Type</th>
              <th scope="col">File Size</th>
              <th scope="col">Upload Date</th>
              <th scope="col">Status</th>
              <th scope="col" className="documents-table__actions-head">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {documents.map((document) => (
              <tr key={document.id}>
                <td data-label="Document Name">
                  <span className="documents-table__name">{document.name}</span>
                </td>
                <td data-label="File Type">{document.type}</td>
                <td data-label="File Size">
                  {document.size ? formatBytes(document.size) : '—'}
                </td>
                <td data-label="Upload Date">{formatDate(document.uploadedAt)}</td>
                <td data-label="Status">
                  <span className={`documents-status documents-status--${statusClass(document.status)}`}>
                    {document.status}
                  </span>
                </td>
                <td data-label="Actions">
                  <div className="documents-table__actions">
                    <button
                      type="button"
                      className={`documents-icon-button${
                        downloadingId === document.id
                          ? ' documents-icon-button--loading'
                          : ''
                      }`}
                      onClick={() => onDownload(document)}
                      disabled={downloadingId === document.id}
                      aria-label={`Download ${document.name}`}
                      title={downloadingId === document.id ? 'Downloading…' : 'Download'}
                    >
                      {downloadingId === document.id ? (
                        <LoaderCircle size={17} aria-hidden="true" />
                      ) : (
                        <Download size={17} aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      className={`documents-icon-button documents-icon-button--danger${
                        deletingId === document.id
                          ? ' documents-icon-button--loading'
                          : ''
                      }`}
                      onClick={() => onDelete(document)}
                      disabled={Boolean(deletingId)}
                      aria-label={`Delete ${document.name}`}
                      title={deletingId === document.id ? 'Deleting…' : 'Delete'}
                    >
                      {deletingId === document.id ? (
                        <LoaderCircle size={17} aria-hidden="true" />
                      ) : (
                        <Trash2 size={17} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
