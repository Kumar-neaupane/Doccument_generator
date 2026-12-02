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

export const businessService = {
  getMe() {
    return api
      .get('/api/businesses/me')
      .then((response) => readJson(response, 'Business response was invalid.'))
  },

  updateMe(payload) {
    return api
      .put('/api/businesses/me', payload)
      .then((response) => readJson(response, 'Business update response was invalid.'))
  },
}

export default businessService
