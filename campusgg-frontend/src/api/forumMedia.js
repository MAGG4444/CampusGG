import { API_URL, apiFetch, request } from './request.js'

const postMediaPath = id => `/forum/media/${encodeURIComponent(id)}`
export const postMediaUrl = id => `${API_URL}${postMediaPath(id)}`

export function uploadPostMedia(file, token, signal) {
  const body = new FormData()
  body.append('file', file)
  return request('/forum/media', { method: 'POST', body, token, signal })
}

export async function previewPostMedia(id, token, signal) {
  const response = await apiFetch(`${postMediaPath(id)}/preview`, { token, signal })
  if (!response.ok) throw new Error('Preview unavailable.')
  return response.blob()
}

export function retainPostMedia(id, token) {
  return request(`${postMediaPath(id)}/retain`, { method: 'PATCH', token })
}

export function removePostMedia(id, token) {
  return request(postMediaPath(id), { method: 'DELETE', token })
}
