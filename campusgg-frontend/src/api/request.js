export const API_URL =
  import.meta.env?.VITE_API_URL || 'http://localhost:3000'

const unauthorizedListeners = new Set()

export function onUnauthorized(listener) {
  unauthorizedListeners.add(listener)
  return () => unauthorizedListeners.delete(listener)
}

// Only replay idempotent reads. A failed mutation may already have committed.
export async function apiFetch(path, { token, fetchImpl = fetch, ...options } = {}) {
  const retryRead = token && (options.method ?? 'GET') === 'GET'
  for (let attempt = 0; ; attempt++) {
    options.signal?.throwIfAborted()
    const accessToken = token?.readAccessToken ? token.readAccessToken() : token
    const init = {
      ...options,
      headers: {
        ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...options.headers,
      },
    }
    try {
      const response = await fetchImpl(`${API_URL}${path}`, init)
      if (response.status === 401 && token && !options.signal?.aborted) {
        for (const listener of unauthorizedListeners) listener(accessToken)
      }
      const transient = response.status === 408 || response.status >= 500
      if (!retryRead || !transient || attempt >= 2) return response
    } catch (err) {
      const transient = err instanceof TypeError || err.name === 'TimeoutError'
      if (!retryRead || !transient || options.signal?.aborted || attempt >= 2) throw err
    }
    await new Promise(resolve => setTimeout(resolve, 300 * (attempt + 1)))
  }
}

export async function request(path, options) {
  const response = await apiFetch(path, options)
  const data = await response.json().catch(() => null)

  if (!response.ok) {
    const message = Array.isArray(data?.message)
      ? data.message.join(', ')
      : data?.message

    const error = new Error(
      message || `Request failed (${response.status})`
    )

    error.status = response.status
    error.data = data
    throw error
  }

  return data
}
