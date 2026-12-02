import { useRef, useState } from 'react'
import { UploadCloud } from 'lucide-react'
import { ACCEPTED_FILE_ATTRIBUTES, MAX_UPLOAD_MB } from '../services/documentService'

export default function FileDropzone({ onFiles, disabled = false, inputRef: providedInputRef }) {
  const fallbackInputRef = useRef(null)
  const inputRef = providedInputRef || fallbackInputRef
  const [isDragging, setIsDragging] = useState(false)

  const handleDrop = (event) => {
    event.preventDefault()
    setIsDragging(false)
    if (!disabled && event.dataTransfer.files?.length) {
      onFiles(event.dataTransfer.files)
    }
  }

  const handleDragLeave = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsDragging(false)
    }
  }

  const handleInputChange = (event) => {
    onFiles(event.target.files)
    event.target.value = ''
  }

  const openFilePicker = () => {
    if (!disabled) inputRef.current?.click()
  }

  const handleZoneClick = (event) => {
    if (disabled || event.target.closest('button')) return
    openFilePicker()
  }

  return (
    <div
      className={`documents-dropzone${isDragging ? ' documents-dropzone--active' : ''}${
        disabled ? ' documents-dropzone--disabled' : ''
      }`}
      onDragEnter={(event) => {
        event.preventDefault()
        if (!disabled) setIsDragging(true)
      }}
      onDragOver={(event) => {
        event.preventDefault()
        if (!disabled) {
          event.dataTransfer.dropEffect = 'copy'
          setIsDragging(true)
        }
      }}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={handleZoneClick}
    >
      <input
        ref={inputRef}
        className="documents-dropzone__input"
        type="file"
        accept={ACCEPTED_FILE_ATTRIBUTES}
        onChange={handleInputChange}
        onClick={(event) => event.stopPropagation()}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
      />

      <span className="documents-dropzone__icon">
        <UploadCloud size={26} aria-hidden="true" />
      </span>
      <h3>Drag and drop your document here</h3>
      <p>or choose a file from your computer</p>
      <button
        type="button"
        className="auth-button documents-dropzone__button"
        onClick={openFilePicker}
        disabled={disabled}
      >
        Browse files
      </button>
      <p className="documents-dropzone__hint">
        PDF, DOC or DOCX · Maximum {MAX_UPLOAD_MB} MB per file
      </p>
    </div>
  )
}
