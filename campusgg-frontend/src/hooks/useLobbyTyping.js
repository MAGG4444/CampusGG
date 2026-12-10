import { useEffect, useRef, useState } from 'react'
import { createAppSocket } from '../api/appSocket.js'

const typingExpiry = 3000
const repeatInterval = 1000

export function useLobbyTyping(lobbyId, token, userId) {
  const [players, setPlayers] = useState({})
  const publish = useRef(null)

  useEffect(() => {
    if (!lobbyId || !token) return undefined
    let socket
    try { socket = createAppSocket('lobby-typing', { lobbyId, token }) }
    catch { return undefined }
    const timers = new Map()
    let ready = false
    let lastSent = 0
    let sending = false

    function remove(id) {
      clearTimeout(timers.get(id))
      timers.delete(id)
      setPlayers(current => {
        if (!Object.hasOwn(current, id)) return current
        const next = { ...current }
        delete next[id]
        return next
      })
    }

    function receive(event) {
      if (!event || typeof event.userId !== 'string' || event.userId === userId) return
      const { userId: id, name, typing } = event
      if (typing === false) remove(id)
      if (typing !== true || typeof name !== 'string') return
      clearTimeout(timers.get(id))
      timers.set(id, setTimeout(() => remove(id), typingExpiry))
      setPlayers(current => current[id] === name ? current : { ...current, [id]: name })
    }

    function reset() {
      ready = false
      sending = false
      lastSent = 0
      for (const timer of timers.values()) clearTimeout(timer)
      timers.clear()
    }

    function disconnected() {
      reset()
      setPlayers({})
    }

    function activate() { ready = true }

    socket.on('lobby-typing:ready', activate)
    socket.on('lobby-typing:update', receive)
    socket.on('disconnect', disconnected)
    socket.connect()
    publish.current = (typing) => {
      if (!ready || !socket.connected) return
      const now = Date.now()
      if (typing ? sending && now - lastSent < repeatInterval : !sending) return
      lastSent = now
      sending = typing
      if (typing) socket.volatile.emit('lobby-typing:update', true)
      else socket.emit('lobby-typing:update', false)
    }

    return () => {
      publish.current?.(false)
      publish.current = null
      reset()
      socket.off('lobby-typing:ready', activate)
      socket.off('lobby-typing:update', receive)
      socket.off('disconnect', disconnected)
      socket.disconnect()
    }
  }, [lobbyId, token, userId])

  return { names: Object.values(players), publish }
}
