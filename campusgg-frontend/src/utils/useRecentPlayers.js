import { onPageReturn } from './onPageReturn.js'
import { useCallback, useEffect, useState } from 'react'
import { getRecentPlayers } from '../api/recentPlayers.js'

export function useRecentPlayers(token, enabled) {
  const [snapshot, setSnapshot] = useState(null)
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision(value => value + 1), [])
  useEffect(() => {
    if (!token || !enabled) return undefined
    const controller = new AbortController()
    getRecentPlayers(token, { signal: controller.signal })
      .then(items => { if (!controller.signal.aborted) setSnapshot({ token, status: 'ready', items }) })
      .catch(() => { if (!controller.signal.aborted) setSnapshot({ token, status: 'error', items: [] }) })
    return () => controller.abort()
  }, [token, enabled, revision])
  useEffect(() => {
    if (!enabled || !token || typeof window === 'undefined') return undefined
    return onPageReturn(refresh)
  }, [enabled, token, refresh])
  if (!token) return { status: 'signin', items: [] }
  return enabled && snapshot?.token === token
    ? snapshot : { status: 'loading', items: [] }
}
