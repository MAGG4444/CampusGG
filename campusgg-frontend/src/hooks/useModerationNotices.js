import { useCallback, useEffect, useState } from 'react'
import { request } from '../api/request.js'
import { onPageReturn } from '../utils/onPageReturn.js'

const path = '/users/me/moderation-notices'
const empty = []
const key = ({ type, id }) => `${type}:${id}`

function mergeNotice(notice, previous) {
  const version = notice.version ?? 1
  if (previous && previous.version > version) return previous
  return {
    ...notice, version,
    appeal: notice.appeal ?? previous?.appeal ?? null,
    read: Boolean(notice.readAt) || (previous?.version === version && previous.read),
  }
}

export function useModerationNotices(token) {
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    let loading = false
    async function refresh() {
      if (loading || document.hidden) return
      loading = true
      try {
        const { items } = await request(path, { token, signal: controller.signal, cache: 'no-store' })
        if (controller.signal.aborted) return
        setResult(previous => {
          const known = new Map(previous?.token === token ? previous.items.map(item => [key(item), item]) : [])
          return { token, items: items.map(item => mergeNotice(item, known.get(key(item)))) }
        })
      } catch (error) {
        if (!controller.signal.aborted) setResult(previous => ({
          token, failed: true, items: previous?.token === token && error.status !== 401 && error.status !== 403 ? previous.items : empty,
        }))
      } finally {
        loading = false
      }
    }
    void refresh()
    const stop = onPageReturn(refresh)
    const timer = setInterval(refresh, 60000)
    return () => { controller.abort(); clearInterval(timer); stop?.() }
  }, [token, attempt])

  const markRead = useCallback(async ({ type, id, version }, signal) => {
    await request(`${path}/read`, { method: 'PATCH', token, signal, body: JSON.stringify({ notices: [{ type, id, version }] }) })
    if (signal.aborted) return
    setResult(previous => previous?.token !== token ? previous : {
      ...previous, items: previous.items.map(item => item.type === type && item.id === id && item.version === version ? { ...item, read: true } : item),
    })
  }, [token])

  async function submitAppeal({ type, id }, reason) {
    try {
      const appeal = await request(`${path}/${type}/${encodeURIComponent(id)}/appeal`, {
        method: 'POST', token, body: JSON.stringify({ reason }),
      })
      setResult(previous => previous?.token !== token ? previous : {
        ...previous, items: previous.items.map(item => item.type === type && item.id === id
          ? { ...item, appeal: item.appeal ?? appeal } : item),
      })
    } catch (error) {
      if (error.status === 409) setAttempt(n => n + 1)
      throw error
    }
  }

  const current = result?.token === token ? result : null
  const items = current?.items ?? empty
  const unreadCount = items.filter(item => !item.read).length
  return { items, unreadCount, loading: !current, failed: current?.failed, markRead, submitAppeal, retry: () => setAttempt(n => n + 1) }
}
