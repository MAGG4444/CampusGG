import { io } from 'socket.io-client'

export function subscribeDirectMessages(token, onChange, onConnectionsChange, connect = io, config = import.meta.env || {}, onTyping, onForumNotificationsChange) {
  if (!token) return () => {}
  const pageOrigin = globalThis.location?.origin || 'http://localhost:5173'
  const apiOrigin = new URL(config.VITE_API_URL || 'http://localhost:3000', pageOrigin).origin
  const origin = new URL(config.VITE_SOCKET_URL || apiOrigin, pageOrigin).origin
  const socket = connect(`${origin}/direct-messages`, {
    path: config.VITE_SOCKET_PATH || '/socket.io',
    auth: { token },
    autoConnect: false,
    reconnection: true,
    timeout: 8000,
  })
  let timer
  const pending = new Set()
  const notificationIds = new Set()
  function schedule(callback) {
    // Batch bursts so notification delivery cannot repeatedly abort REST reads.
    if (!callback) return
    pending.add(callback)
    if (timer !== undefined) return
    timer = setTimeout(() => {
      timer = undefined
      for (const refresh of pending) refresh()
      pending.clear()
    }, 100)
  }
  const messages = () => schedule(onChange)
  const connections = () => schedule(onConnectionsChange)
  function refreshForumNotifications() {
    const ids = [...notificationIds]
    notificationIds.clear()
    onForumNotificationsChange(ids)
  }
  function forumNotifications(id) {
    if (!onForumNotificationsChange) return
    if (typeof id === 'string') notificationIds.add(id)
    schedule(refreshForumNotifications)
  }
  function ready() {
    connections()
    messages()
    forumNotifications()
  }
  socket.on('direct-messages:ready', ready)
  if (onConnectionsChange) socket.on('connections:changed', connections)
  socket.on('direct-messages:changed', messages)
  if (onTyping) socket.on('direct-messages:typing', onTyping)
  if (onForumNotificationsChange) socket.on('forum-notifications:changed', forumNotifications)
  socket.connect()
  function stop() {
    if (onTyping) socket.off('direct-messages:typing', onTyping)
    if (onForumNotificationsChange) socket.off('forum-notifications:changed', forumNotifications)
    clearTimeout(timer)
    socket.off('direct-messages:ready', ready)
    if (onConnectionsChange) socket.off('connections:changed', connections)
    socket.off('direct-messages:changed', messages)
    socket.disconnect()
  }
  stop.typing = (target, typing) => { if (socket.connected) socket.volatile.emit('direct-messages:typing', { target, typing }) }
  return stop
}
