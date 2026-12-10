import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { request } from '../api/request.js'
import { forumNotificationsPath as inboxPath, markForumNotificationRead } from '../api/forumNotifications.js'
import { useChat } from '../context/chatContext.js'

function mergeInboxPage(previous, { items, nextCursor }, before) {
  if (before) return { items: [...previous.items, ...items], nextCursor }
  // A first-page refresh can overlap older pages the reader has already loaded.
  const overlap = nextCursor && previous ? previous.items.findIndex(item => item.id === nextCursor) : -1
  if (overlap >= 0 && overlap < previous.items.length - 1) {
    return { items: [...items, ...previous.items.slice(overlap + 1)], nextCursor: previous.nextCursor }
  }
  return { items, nextCursor }
}

export function useForumInbox(token, category) {
  const { forumInboxRevision } = useChat() ?? {}
  const [inbox, setInbox] = useState({ pages: {}, unreadCount: 0, unreadByCategory: {} })
  const [loading, setLoading] = useState('refresh')
  const [failure, setFailure] = useState(null)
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
        setFailure(null)
        setInbox(current => ({
          pages: { ...current.pages, [category]: mergeInboxPage(current.pages[category], result, before) },
          unreadCount: result.unreadCount,
          unreadByCategory: result.unreadByCategory,
        }))
      }
    } catch {
      if (!controller.signal.aborted) setFailure({ category, message: 'Unable to load notifications. Please try again.' })
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setLoading(null)
      }
    }
  }, [category, token])

  const refresh = useCallback(() => {
    setLoading('refresh')
    setFailure(null)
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
    setFailure(null)
    try {
      await request(`${inboxPath}/read`, { token, method: 'PATCH' })
      const readAt = new Date().toISOString()
      setInbox(current => ({
        pages: Object.fromEntries(Object.entries(current.pages).map(([key, page]) => [
          key, { ...page, items: page.items.map(item => item.readAt ? item : { ...item, readAt }) },
        ])),
        unreadCount: 0,
        unreadByCategory: {},
      }))
      await latestRefresh.current()
    } catch {
      setFailure({ message: 'Unable to mark notifications as read. Please try again.' })
    } finally {
      setMarkingAll(false)
    }
  }

  function openNotification(item, itemCategory) {
    if (item.readAt) return
    // The notification link remains usable if marking it as read fails.
    void markForumNotificationRead(token, item.id).then(() => {
      setInbox(current => {
        const page = current.pages[itemCategory]
        if (!page?.items.some(entry => entry.id === item.id && !entry.readAt)) return current
        const readAt = new Date().toISOString()
        return {
          ...current,
          pages: { ...current.pages, [itemCategory]: {
            ...page, items: page.items.map(entry => entry.id === item.id ? { ...entry, readAt } : entry),
          } },
          unreadCount: Math.max(0, current.unreadCount - 1),
          unreadByCategory: {
            ...current.unreadByCategory,
            [itemCategory]: Math.max(0, (current.unreadByCategory[itemCategory] ?? 0) - 1),
          },
        }
      })
    }).catch(() => {})
  }

  function loadMore() {
    const before = inbox.pages[category]?.nextCursor
    if (!before || pending.current) return
    setLoading('more')
    setFailure(null)
    void load(before)
  }

  return {
    ...inbox,
    error: (!failure?.category || failure.category === category) ? failure?.message : undefined,
    loading: Boolean(loading), loadingMore: loading === 'more', markingAll, markAllRead, openNotification,
    refresh, refreshWhenIdle, loadMore,
  }
}
