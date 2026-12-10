import { io } from 'socket.io-client'

export function createAppSocket(namespace, auth, connect = io, config = import.meta.env || {}) {
  const pageOrigin = globalThis.location?.origin || 'http://localhost:5173'
  const apiOrigin = new URL(config.VITE_API_URL || 'http://localhost:3000', pageOrigin).origin
  const origin = new URL(config.VITE_SOCKET_URL || apiOrigin, pageOrigin).origin
  return connect(`${origin}/${namespace}`, {
    path: config.VITE_SOCKET_PATH || '/socket.io',
    auth,
    autoConnect: false,
    reconnection: true,
    timeout: 8000,
  })
}
