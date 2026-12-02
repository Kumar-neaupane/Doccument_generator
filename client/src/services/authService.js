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

export function extractUser(data) {
  if (!data || typeof data !== 'object') return null
  if (data.user && typeof data.user === 'object') return data.user
  if (data.data?.user && typeof data.data.user === 'object') return data.data.user
  if (data.id || data.email) return data
  return null
}

const networkMessages = new Set(['Network Error', 'Request aborted'])

export function getAuthErrorMessage(error, fallback, statusMessages = {}) {
  const status = error?.response?.status
  if (status && statusMessages[status]) return statusMessages[status]

  const body = error?.response?.data
  const bodyMessage = typeof body === 'string' ? body : body?.message || body?.error
  const message = typeof bodyMessage === 'string' ? bodyMessage.trim() : ''
  if (message && !networkMessages.has(message)) return message

  if (error?.message && /timeout/i.test(error.message)) {
    return 'The request timed out. Please try again.'
  }

  return fallback
}

export const authService = {
  register(payload) {
    return api
      .post('/api/auth/register', payload)
      .then((response) => readJson(response, 'Registration response was invalid.'))
  },

  login(credentials) {
    return api
      .post('/api/auth/login', credentials)
      .then((response) => readJson(response, 'Login response was invalid.'))
  },

  me() {
    return api
      .get('/api/auth/me')
      .then((response) => readJson(response, 'Session response was invalid.'))
  },

  async logout() {
    await api.post('/api/auth/logout')
  },
}
