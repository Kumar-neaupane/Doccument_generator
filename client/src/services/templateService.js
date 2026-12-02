import { api } from './api'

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

function normalizeFieldList(value) {
  return Array.isArray(value)
    ? value.filter((field) => typeof field === 'string' && field.trim()).map(String)
    : []
}

export function normalizeTemplate(item) {
  if (!item || typeof item !== 'object') return null

  const id = firstValue(item.id, item.templateId, item.slug, item.key)
  const name = firstValue(item.name, item.title)
  if (!id || !name) return null

  const businessTypes = Array.isArray(item.businessTypes)
    ? item.businessTypes.map(String)
    : []
  const availableFields = normalizeFieldList(item.availableFields)
  const requiredFields = normalizeFieldList(item.requiredFields)
  const defaultFormat = String(firstValue(item.format, item.fileType, item.type) || 'PDF')
    .trim()
    .toUpperCase()
  const formats = normalizeFieldList(item.formats)
    .map((format) => format.trim().toUpperCase())
    .filter((format) => format === 'PDF' || format === 'DOCX')

  return {
    id: String(id),
    name: String(name),
    description: firstValue(item.description, item.shortDescription) || '',
    category: firstValue(item.category, item.categoryName) || '',
    businessTypes,
    format: defaultFormat,
    formats: formats.length ? [...new Set(formats)] : [defaultFormat],
    generationSupported: item.generationSupported === true,
    icon: firstValue(item.icon, item.iconKey) || '',
    availableFields,
    requiredFields,
  }
}

export function normalizeTemplates(data) {
  const list = Array.isArray(data)
    ? data
    : firstValue(data?.templates, data?.items, data?.data?.templates, data?.data?.items) || []

  const seen = new Set()
  return (Array.isArray(list) ? list : [])
    .map(normalizeTemplate)
    .filter((template) => {
      if (!template || seen.has(template.id)) return false
      seen.add(template.id)
      return true
    })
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

function getGeneratedFilename(contentDisposition, templateId, format) {
  const encoded = String(contentDisposition || '').match(/filename\*=UTF-8''([^;]+)/i)
  const standard = String(contentDisposition || '').match(/filename="?([^";]+)"?/i)
  let filename = standard?.[1] || ''

  if (encoded) {
    try {
      filename = decodeURIComponent(encoded[1])
    } catch {
      filename = ''
    }
  }

  const safeFilename = filename
    .split(/[\\/]/)
    .pop()
    .replace(/[^A-Za-z0-9._-]/g, '-')
    .replace(/^\.+/, '')
  return safeFilename || `securebiz-${templateId}.${format.toLowerCase()}`
}

const generatedContentTypes = {
  PDF: 'application/pdf',
  DOCX: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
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
  listTemplates(params = {}) {
    const query = {}

    if (params.businessType) query.businessType = params.businessType
    if (params.category) query.category = params.category

    return api
      .get('/api/templates', { params: query })
      .then((response) => readJson(response, 'Template catalog response was invalid.'))
  },

  getFieldStatus(templateId) {
    return api
      .get(`/api/templates/${encodeURIComponent(String(templateId))}/field-status`)
      .then((response) => readJson(response, 'Template field status response was invalid.'))
  },

  async generate(templateId, format) {
    const normalizedFormat = String(format || '').trim().toUpperCase()
    const contentType = generatedContentTypes[normalizedFormat]
    if (!contentType) throw new Error('Select PDF or DOCX as the document format.')

    let response
    try {
      response = await api.post(
        `/api/templates/${encodeURIComponent(String(templateId))}/generate`,
        { format: normalizedFormat },
        {
          responseType: 'blob',
          headers: { Accept: Object.values(generatedContentTypes).join(', ') },
        },
      )
    } catch (error) {
      const body = error?.response?.data
      if (body && typeof body.text === 'function') {
        const text = await body.text()
        try {
          error.response.data = JSON.parse(text)
        } catch {
          error.response.data = {
            message: 'Document generation failed with an invalid server response.',
          }
        }
      }
      throw error
    }

    const blob = response.data
    if (!blob || typeof blob.size !== 'number' || blob.size === 0) {
      throw new Error('The generated document was empty.')
    }

    const actualContentType = String(blob.type || '').split(';')[0].trim().toLowerCase()
    if (actualContentType !== contentType) {
      throw new Error('The generated document format did not match the requested format.')
    }

    return {
      blob,
      filename: getGeneratedFilename(
        response.headers?.['content-disposition'],
        String(templateId),
        normalizedFormat,
      ),
      format: normalizedFormat,
    }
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
