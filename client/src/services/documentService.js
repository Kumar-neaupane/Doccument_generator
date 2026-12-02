import { api } from './api'

const ALLOWED_MIME_TYPES = Object.freeze({
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
})

export const ACCEPTED_FILE_ATTRIBUTES = [
  '.pdf',
  '.doc',
  '.docx',
  ...Object.values(ALLOWED_MIME_TYPES),
].join(',')

const configuredMaxMb = Number(import.meta.env.VITE_MAX_UPLOAD_MB)

export const MAX_UPLOAD_MB =
  Number.isFinite(configuredMaxMb) && configuredMaxMb > 0 ? configuredMaxMb : 10

export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024

const uploadField = import.meta.env.VITE_UPLOAD_FIELD_NAME || 'file'

export function formatBytes(bytes) {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value <= 0) return '0 B'

  const units = ['B', 'KB', 'MB', 'GB']
  const index = Math.min(
    Math.floor(Math.log(value) / Math.log(1024)),
    units.length - 1,
  )
  const scaled = value / 1024 ** index
  const rounded = index === 0 || scaled >= 10 ? Math.round(scaled) : scaled.toFixed(1)

  return `${rounded} ${units[index]}`
}

export function validateDocumentFile(file) {
  if (!file) return 'Choose a file to upload.'

  const fileName = String(file.name || '')
  const dotIndex = fileName.lastIndexOf('.')
  const extension = dotIndex > -1 ? fileName.slice(dotIndex + 1).toLowerCase() : ''
  const mimeType = String(file.type || '').toLowerCase()

  if (!ALLOWED_MIME_TYPES[extension]) {
    return 'Only PDF, DOC and DOCX files are allowed.'
  }

  if (mimeType && mimeType !== ALLOWED_MIME_TYPES[extension]) {
    return `This ${extension.toUpperCase()} file has an unexpected file type.`
  }

  if (!file.size) {
    return 'This file is empty.'
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return `File is too large. Maximum size is ${formatBytes(MAX_UPLOAD_BYTES)}.`
  }

  return null
}

function readJson(response, fallbackMessage) {
  const contentType = response.headers?.['content-type'] || ''
  if (contentType && !contentType.includes('application/json')) {
    const error = new Error(fallbackMessage)
    error.code = 'INVALID_RESPONSE'
    throw error
  }
  return response.data
}

function firstValue(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '') ?? null
}

function extensionFromName(name) {
  const fileName = String(name || '')
  const dotIndex = fileName.lastIndexOf('.')
  return dotIndex > -1 ? fileName.slice(dotIndex + 1).toUpperCase() : 'FILE'
}

export function normalizeDocument(item) {
  if (!item || typeof item !== 'object') return null

  const id = firstValue(item.id, item._id, item.documentId)
  const name = firstValue(item.name, item.fileName, item.originalName, item.originalFilename)
  if (!id || !name) return null

  return {
    id,
    name,
    type:
      firstValue(item.type, item.mimeType, item.contentType, item.content_type) ||
      extensionFromName(name),
    size: firstValue(item.size, item.fileSize, item.bytes),
    status: firstValue(item.status, item.uploadStatus) || 'Uploaded',
    uploadedAt: firstValue(item.uploadedAt, item.createdAt, item.uploadDate, item.created_at),
    downloadUrl: firstValue(item.downloadUrl, item.url, item.fileUrl),
  }
}

export function normalizeDocuments(data) {
  const list = Array.isArray(data)
    ? data
    : firstValue(data?.documents, data?.items, data?.data?.documents, data?.data?.items) || []

  if (!Array.isArray(list)) return []
  return list.map(normalizeDocument).filter(Boolean)
}

export function getUploadedDocument(data) {
  if (!data || typeof data !== 'object') return null
  const candidate = firstValue(data.document, data.data?.document, data.data, data) || null
  return normalizeDocument(candidate)
}

function triggerDownload(href, filename) {
  const link = window.document.createElement('a')
  link.href = href
  link.download = filename || 'download'
  link.rel = 'noopener'
  window.document.body.appendChild(link)
  link.click()
  link.remove()
}

const downloadableMimeTypes = new Set([
  ...Object.values(ALLOWED_MIME_TYPES),
  'application/octet-stream',
  'binary/octet-stream',
])

async function saveDownloadResponse(blob, fallbackName) {
  if (!blob || !blob.size) {
    throw new Error('The download response was empty.')
  }

  const contentType = String(blob.type || '').toLowerCase()

  if (contentType.includes('application/json')) {
    let data
    try {
      data = JSON.parse(await blob.text())
    } catch {
      throw new Error('The download response was invalid.')
    }

    const url = firstValue(data?.downloadUrl, data?.url, data?.fileUrl)
    if (!url || typeof url !== 'string') {
      throw new Error('The server did not provide a download link.')
    }

    triggerDownload(url, firstValue(data?.fileName, data?.name) || fallbackName)
    return
  }

  if (contentType && !downloadableMimeTypes.has(contentType)) {
    throw new Error('The download response was invalid.')
  }

  const objectUrl = URL.createObjectURL(blob)
  triggerDownload(objectUrl, fallbackName)
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}

export const documentService = {
  list() {
    return api
      .get('/api/documents')
      .then((response) => readJson(response, 'Document list response was invalid.'))
  },

  upload(file, onProgress) {
    const formData = new FormData()
    formData.append(uploadField, file)

    return api
      .post('/api/documents/upload', formData, {
        headers: { 'Content-Type': undefined },
        onUploadProgress: (event) => {
          if (!event.total) return
          const percent = Math.round((event.loaded * 100) / event.total)
          onProgress?.(Math.min(percent, 99))
        },
      })
      .then((response) => readJson(response, 'Upload response was invalid.'))
  },

  async download(document) {
    if (document.downloadUrl) {
      triggerDownload(document.downloadUrl, document.name)
      return
    }

    const response = await api.get(`/api/documents/${encodeURIComponent(document.id)}`, {
      responseType: 'blob',
    })
    await saveDownloadResponse(response.data, document.name)
  },

  remove(id) {
    return api.delete(`/api/documents/${encodeURIComponent(String(id))}`)
  },
}
