import { Download, Eye, Inbox, LoaderCircle } from 'lucide-react'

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
  return String(status || 'generated')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
}

export default function GeneratedDocumentList({ documents, loading, onPreview, onDownload }) {
  if (loading) {
    return (
      <div className="documents-card documents-list-state" role="status">
        <LoaderCircle size={20} aria-hidden="true" />
        Loading generated documents…
      </div>
    )
  }

  if (!documents.length) {
    return (
      <div className="documents-card documents-list-state">
        <Inbox size={28} aria-hidden="true" />
        <h3>No generated templates yet</h3>
        <p>Generate a template to see it listed here.</p>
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
              <th scope="col">Generated Date</th>
              <th scope="col">Type</th>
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
                  {document.templateName ? (
                    <span className="templates-list__template">{document.templateName}</span>
                  ) : null}
                </td>
                <td data-label="Generated Date">{formatDate(document.generatedAt)}</td>
                <td data-label="Type">{document.type}</td>
                <td data-label="Status">
                  <span className={`documents-status documents-status--${statusClass(document.status)}`}>
                    {document.status}
                  </span>
                </td>
                <td data-label="Actions">
                  <div className="documents-table__actions">
                    <button
                      type="button"
                      className="documents-icon-button"
                      onClick={() => onPreview(document)}
                      aria-label={`Preview ${document.name}`}
                      title="Preview"
                    >
                      <Eye size={17} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="documents-icon-button"
                      onClick={() => onDownload(document)}
                      aria-label={`Download ${document.name}`}
                      title="Download"
                    >
                      <Download size={17} aria-hidden="true" />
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
