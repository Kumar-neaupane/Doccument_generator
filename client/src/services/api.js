import axios from 'axios'

const configuredBaseURL =
  import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '/'

export const api = axios.create({
  baseURL: configuredBaseURL.replace(/\/+$/, '') || '/',
  withCredentials: true,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

const networkMessages = new Set(['Network Error', 'Request aborted'])

export function getApiErrorMessage(error, fallback, statusMessages = {}) {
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

export default api
