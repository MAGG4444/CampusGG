import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { request } from '../api/request.js'
import { forumNotificationsPath as inboxPath, markForumNotificationRead } from '../api/forumNotifications.js'
import { useChat } from '../context/chatContext.js'

export function useForumInbox(token, category) {
  const { forumInboxRevision } = useChat() ?? {}
  const [page, setPage] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [markingAll, setMarkingAll] = useState(false)
  const pending = useRef(null)

  const load = useCallback(async (before) => {
    if (before && pending.current) return
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    try {
      const query = new URLSearchParams({ category })
      if (before) query.set('before', before)
      const result = await request(`${inboxPath}?${query}`, { token, signal: controller.signal })
      if (!controller.signal.aborted) {
        setError('')
        setPage(current => ({
          ...result,
          category,
          items: before ? [...(current?.items ?? []), ...result.items] : result.items,
        }))
      }
    } catch {
      if (!controller.signal.aborted) setError('Unable to load notifications. Please try again.')
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setLoading(false)
      }
    }
  }, [category, token])

  const refresh = useCallback(() => {
    setLoading(true)
    setError('')
    return load()
  }, [load])
  const latestRefresh = useRef(refresh)
  useLayoutEffect(() => { latestRefresh.current = refresh }, [refresh])

  const refreshWhenIdle = useCallback(() => {
    if (!pending.current) void refresh()
  }, [refresh])

  useEffect(() => {
    const initialLoad = window.setTimeout(refreshWhenIdle, 0)
    window.addEventListener('focus', refreshWhenIdle)
    return () => {
      window.clearTimeout(initialLoad)
      pending.current?.abort()
      pending.current = null
      window.removeEventListener('focus', refreshWhenIdle)
    }
  }, [refreshWhenIdle, forumInboxRevision])

  async function markAllRead() {
    setMarkingAll(true)
    setError('')
    try {
      await request(`${inboxPath}/read`, { token, method: 'PATCH' })
      await latestRefresh.current()
    } catch {
      setError('Unable to mark notifications as read. Please try again.')
    } finally {
      setMarkingAll(false)
    }
  }

  function openNotification(item) {
    if (item.readAt) return
    // The notification link remains usable if marking it as read fails.
    void markForumNotificationRead(token, item.id).then(() => {
      setPage(current => {
        if (!current?.items.some(entry => entry.id === item.id && !entry.readAt)) return current
        const readAt = new Date().toISOString()
        return {
          ...current,
          items: current.items.map(entry => entry.id === item.id ? { ...entry, readAt } : entry),
          unreadCount: Math.max(0, current.unreadCount - 1),
          unreadByCategory: {
            ...current.unreadByCategory,
            [category]: Math.max(0, (current.unreadByCategory?.[category] ?? 0) - 1),
          },
        }
      })
    }).catch(() => {})
  }

  function loadMore() {
    if (page?.category !== category || !page.nextCursor || pending.current) return
    setLoading(true)
    setError('')
    void load(page.nextCursor)
  }

  return {
    page: page?.category === category ? page : null,
    unreadCount: page?.unreadCount ?? 0,
    unreadByCategory: page?.unreadByCategory ?? {},
    loading, error, markingAll, markAllRead, openNotification,
    refresh, refreshWhenIdle, loadMore,
  }
}
