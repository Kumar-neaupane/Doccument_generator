import { api } from './api'

export const PREDEFINED_TEMPLATES = [
  {
    id: 'business-letterhead',
    name: 'Business Letterhead',
    description: 'Formal company letterhead with space for your registered business details.',
    format: 'DOCX',
    icon: 'letterhead',
  },
  {
    id: 'business-invoice',
    name: 'Business Invoice',
    description: 'Clean invoice layout for billing clients and recording payments.',
    format: 'PDF',
    icon: 'invoice',
  },
  {
    id: 'business-profile',
    name: 'Business Profile',
    description: 'Professional overview of your company, services and contact details.',
    format: 'PDF',
    icon: 'profile',
  },
  {
    id: 'service-agreement',
    name: 'Service Agreement',
    description: 'Structured agreement outline for documenting services and terms.',
    format: 'DOCX',
    icon: 'agreement',
  },
]

const templateIdField = import.meta.env.VITE_TEMPLATE_ID_FIELD || 'templateId'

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

export function normalizeTemplate(item) {
  if (!item || typeof item !== 'object') return null

  const id = firstValue(item.id, item.templateId, item.slug, item.key)
  const name = firstValue(item.name, item.title)
  if (!id || !name) return null

  return {
    id: String(id),
    name: String(name),
    description: firstValue(item.description, item.shortDescription) || '',
    format: firstValue(item.format, item.fileType, item.type) || 'PDF',
    icon: firstValue(item.icon, item.iconKey) || '',
  }
}

export function normalizeTemplates(data) {
  const list = Array.isArray(data)
    ? data
    : firstValue(data?.templates, data?.items, data?.data?.templates, data?.data?.items) || []

  const fromBackend = (Array.isArray(list) ? list : []).map(normalizeTemplate).filter(Boolean)
  const merged = PREDEFINED_TEMPLATES.map((fallback) => {
    const match = fromBackend.find(
      (item) =>
        item.id === fallback.id || item.name.toLowerCase() === fallback.name.toLowerCase(),
    )
    return match ? { ...fallback, ...match, icon: match.icon || fallback.icon } : fallback
  })

  fromBackend.forEach((item) => {
    if (!merged.some((template) => template.id === item.id)) merged.push(item)
  })

  return merged
}

export function normalizeGeneratedDocument(item) {
  if (!item || typeof item !== 'object') return null

  const id = firstValue(item.id, item._id, item.documentId, item.generatedId)
  const name = firstValue(item.name, item.fileName, item.documentName, item.title)
  if (!id || !name) return null

  return {
    id: String(id),
    name: String(name),
    type: firstValue(item.type, item.mimeType, item.fileType, item.format) || 'PDF',
    status: firstValue(item.status, item.generationStatus) || 'Generated',
    generatedAt: firstValue(item.generatedAt, item.createdAt, item.created_at, item.date),
    downloadUrl: firstValue(item.downloadUrl, item.url, item.fileUrl),
    previewUrl: firstValue(item.previewUrl, item.url, item.fileUrl),
    templateName: firstValue(item.templateName, item.template?.name),
  }
}

export function normalizeGeneratedDocuments(data) {
  const list = Array.isArray(data)
    ? data
    : firstValue(
        data?.generatedDocuments,
        data?.documents,
        data?.items,
        data?.data?.generatedDocuments,
        data?.data?.documents,
      ) || []

  return (Array.isArray(list) ? list : [])
    .map(normalizeGeneratedDocument)
    .filter(Boolean)
}

export function getGeneratedDocument(data) {
  if (!data || typeof data !== 'object') return null

  const candidate =
    firstValue(
      data.document,
      data.generatedDocument,
      data.data?.document,
      data.data?.generatedDocument,
      data.data,
    ) || null

  return normalizeGeneratedDocument(candidate)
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
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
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

export const templateService = {
  listTemplates() {
    return api
      .get('/api/templates')
      .then((response) => readJson(response, 'Template catalog response was invalid.'))
  },

  generate(templateId) {
    return api
      .post('/api/templates/generate', { [templateIdField]: templateId })
      .then((response) => readJson(response, 'Generation response was invalid.'))
  },

  listGenerated() {
    return api
      .get('/api/templates/generated')
      .then((response) => readJson(response, 'Generated documents response was invalid.'))
  },

  getGenerated(id) {
    return api
      .get(`/api/templates/generated/${encodeURIComponent(String(id))}`)
      .then((response) => readJson(response, 'Generated document response was invalid.'))
  },

  async download(document) {
    const response = await api.get(
      `/api/templates/generated/${encodeURIComponent(document.id)}`,
      { responseType: 'blob' },
    )
    await saveDownloadResponse(response.data, document.name)
  },
}
