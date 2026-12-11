import { request } from './request.js'
import { profilePayload, profileResponseFields } from '../utils/profile.js'

export function deleteCurrentUser(password, token, fetchImpl) {
  return request('/users/me', { method: 'DELETE', token, fetchImpl, body: JSON.stringify({ password }) })
}

export async function updateUserProfile(values, token, fetchImpl) {
  if (!token) throw new Error('Please sign in before updating your profile.')
  const options = {
    method: 'PATCH',
    token,
    body: JSON.stringify({ ...profilePayload(values), ...(values.avatarPixels !== undefined ? { avatarPixels: values.avatarPixels } : {}) }),
  }
  const data = await request('/users/me', { ...options, fetchImpl })
  if (!data || typeof data.id !== 'string' || !data.id) {
    throw new Error('Invalid profile response from server.')
  }
  return { id: data.id, ...profileResponseFields(data) }
}

export async function getCurrentUser(token, fetchImpl) {
  if (!token) throw new Error('Please sign in to retrieve your profile.')
  const data = await request('/users/me', { token, fetchImpl })
  if (!data || typeof data.id !== 'string' || !data.id
    || typeof data.username !== 'string' || typeof data.email !== 'string') {
    throw new Error('Invalid profile response from server.')
  }
  return {
    id: data.id,
    username: data.username,
    email: data.email,
    ...profileResponseFields(data),
    isAdmin: data.isAdmin === true,
  }
}
