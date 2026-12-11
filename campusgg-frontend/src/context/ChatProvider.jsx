import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChatContext } from './chatContext.js'
import { useAuth } from './useAuth.js'
import { getHistory, listConversations, postMessage, readMessages } from '../api/directMessages.js'
import { subscribeDirectMessages } from '../api/directMessageSocket.js'
import { getForumNotification, markForumNotificationRead } from '../api/forumNotifications.js'
import { useNotifications } from '../components/notifications/useNotifications.js'
import { forumActivityToast } from '../utils/forumNotificationPresentation.js'
import { useFriendPresence } from '../utils/useFriendPresence.js'
import { useConnectionLists } from '../utils/useConnections.js'

const POLL_MS = 4000
function mergeMessages(previous, current) {
  const unique = new Map(previous.map(item => [item.id, item]))
  for (const item of current) unique.set(item.id, item)
  return [...unique.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
}
function SessionChat({ children, token, socketToken, userId, onOpenSidebar }) {
  const navigate = useNavigate()
  const presence = useFriendPresence(token)
  const { addNotification, dismissNotification } = useNotifications()
  const [chatConversations, setConversations] = useState([])
  const [selectedConversationId, setSelectedId] = useState(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [friendshipRevision, setFriendshipRevision] = useState(0)
  const connections = useConnectionLists(token, friendshipRevision)
  const [feedbackRevision, setFeedbackRevision] = useState(0)
  const [forumInboxRevision, setForumInboxRevision] = useState(0)
  const [newFriend, setNewFriend] = useState(null)
  const [history, setHistory] = useState({ id: null, items: [], nextBefore: null, loaded: false })
  const [drafts, setDrafts] = useState({})
  const [error, setError] = useState('')
  const [historyError, setHistoryError] = useState('')
  const [sending, setSending] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [revision, setRevision] = useState(0)
  const [typingPeer, setTypingPeer] = useState(null)
  const typingSocket = useRef(null)
  const latestIncoming = useRef(null)
  const typingExpiry = useRef(null)
  const lastTyping = useRef(0)
  const active = useRef(true)
  const selected = useRef(null)
  const sendLock = useRef(false)
  const olderLock = useRef(false)
  const openingUnreadCount = useRef(0)
  const readPending = useRef(new Set())
  const refresh = useCallback(() => setRevision(value => value + 1), [])
  useEffect(() => {
    if (!token) return undefined
    const controller = new AbortController()
    const seenActivities = new Set()
    const shownToasts = new Set()
    function handleForumNotifications(ids) {
      setForumInboxRevision(value => value + 1)
      for (const id of ids) {
        if (seenActivities.has(id)) continue
        seenActivities.add(id)
        void getForumNotification(token, id, controller.signal).then(item => {
          if (controller.signal.aborted) return
          const toast = forumActivityToast(item)
          if (!toast) return
          const { target, ...notification } = toast
          shownToasts.add(addNotification({
            ...notification,
            onOpen() {
              void navigate(target)
              void markForumNotificationRead(token, item.id).then(() => {
                if (!controller.signal.aborted) setForumInboxRevision(value => value + 1)
              }).catch(() => {})
            },
          }))
        }).catch(() => {
          // The inbox can still show the notification if the toast request fails.
        })
      }
    }
    // Push notifications accelerate REST refreshes. Existing polling remains
    // active when the socket is disconnected or the proxy is unavailable.
    try {
      const stop = subscribeDirectMessages(socketToken, refresh, () => setFriendshipRevision(value => value + 1), undefined, undefined, event => {
        if (event.sender !== selected.current) return
        clearTimeout(typingExpiry.current)
        setTypingPeer(event.typing ? event.sender : null)
        if (event.typing) typingExpiry.current = setTimeout(() => setTypingPeer(null), 3000)
      }, handleForumNotifications)
      typingSocket.current = stop
      return () => {
        controller.abort()
        for (const id of shownToasts) dismissNotification(id)
        clearTimeout(typingExpiry.current)
        typingSocket.current = null
        stop()
      }
    }
    catch { return undefined }
  }, [token, socketToken, refresh, addNotification, dismissNotification, navigate])
  useEffect(() => { active.current = true; return () => { active.current = false } }, [])

  useEffect(() => {
    if (!token) return undefined
    const controller = new AbortController()
    let timer
    async function poll() {
      try {
        const items = await listConversations(token, { signal: controller.signal })
        if (!controller.signal.aborted) { setConversations(items); setError('') }
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message || 'Could not load conversations')
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(poll, POLL_MS)
      }
    }
    void poll()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [token, revision])

  useEffect(() => {
    if (!token || !selectedConversationId) return undefined
    const controller = new AbortController()
    const id = selectedConversationId
    let timer
    async function poll() {
      try {
        let page = await getHistory(token, id, { signal: controller.signal })
        // The saved boundary can precede the newest page.
        while (page.nextBefore && openingUnreadCount.current > page.items.filter(item => item.recipientId === userId && !item.readAt).length) {
          const older = await getHistory(token, id, { before: page.nextBefore, signal: controller.signal })
          page = { items: [...older.items, ...page.items], nextBefore: older.nextBefore }
        }
        if (controller.signal.aborted || selected.current !== id) return
        const newest = page.items.findLast(item => item.senderId === id)?.id
        if (newest && latestIncoming.current && newest !== latestIncoming.current) {
          clearTimeout(typingExpiry.current)
          setTypingPeer(null)
        }
        latestIncoming.current = newest || 'empty'
        openingUnreadCount.current = 0
        setHistory(previous => {
          const same = previous.id === id && previous.loaded
          return { id, loaded: true, items: mergeMessages(same ? previous.items : [], page.items), nextBefore: same && previous.items.length > 50 ? previous.nextBefore : page.nextBefore }
        })
        setHistoryError('')
      } catch (err) {
        if (controller.signal.aborted || selected.current !== id) return
        if (err.status === 403 || err.status === 404) {
          setHistory({ id, items: [], loaded: false, nextBefore: null })
          setNewFriend(null); selected.current = null; setSelectedId(null); refresh()
        }
        setHistoryError(err.message || 'Could not load messages')
      } finally {
        if (!controller.signal.aborted && selected.current === id) timer = setTimeout(poll, POLL_MS)
      }
    }
    void poll()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [token, selectedConversationId, revision, refresh, userId])

  function selectConversation(id) {
    if (selected.current) typingSocket.current?.typing(selected.current, false)
    clearTimeout(typingExpiry.current); setTypingPeer(null); lastTyping.current = 0
    setDetailsOpen(false)
    latestIncoming.current = null
    openingUnreadCount.current = chatConversations.find(item => item.id === id)?.unreadCount ?? 0
    selected.current = id
    setSelectedId(id); setNewFriend(null); setHistoryError('')
    setHistory(previous => previous.id === id ? previous : { id, items: [], nextBefore: null, loaded: false })
  }
  function friendRemoved(id) {
    if (selected.current === id) selectConversation(null)
    setConversations(previous => previous.filter(person => person.id !== id))
    setDrafts(previous => { const next = { ...previous }; delete next[id]; return next })
    setFriendshipRevision(value => value + 1)
    refresh()
  }
  function openConversation(person) {
    onOpenSidebar?.()
    selectConversation(person.id)
    setNewFriend({ id: person.id, username: person.name || person.displayName || person.username, handle: person.username, profilePictureVersion: person.profilePictureVersion, details: { bio: person.bio }, messages: [], unreadCount: 0 })
  }
  const messageDraft = drafts[selectedConversationId] || ''
  function setMessageDraft(value) {
    if (!selectedConversationId) return
    setDrafts(previous => ({ ...previous, [selectedConversationId]: value }))
    if (!value || Date.now() - lastTyping.current >= 900) {
      typingSocket.current?.typing(selectedConversationId, Boolean(value))
      lastTyping.current = value ? Date.now() : 0
    }
  }
  async function sendMessage(value) {
    const id = selected.current
    const content = value.trim()
    if (!token || !id || !content || content.length > 2000 || sendLock.current) return false
    sendLock.current = true; setSending(true); setHistoryError('')
    try {
      const result = await postMessage(token, id, content)
      typingSocket.current?.typing(id, false)
      if (!active.current) return false
      if (selected.current === id) setHistory(previous => ({ ...previous, id, items: mergeMessages(previous.id === id ? previous.items : [], [result]) }))
      setDrafts(previous => previous[id] === value ? { ...previous, [id]: '' } : previous)
      refresh(); return true
    } catch (err) {
      if (active.current && selected.current === id) setHistoryError(err.message || 'Could not send message')
      return false
    } finally { sendLock.current = false; if (active.current) setSending(false) }
  }
  const markRead = useCallback(async (id, ids) => {
    if (!token || selected.current !== id || !ids.length) return
    const fresh = [...new Set(ids)].filter(value => !readPending.current.has(value)).slice(0, 100)
    if (!fresh.length) return
    fresh.forEach(value => readPending.current.add(value))
    try {
      await readMessages(token, id, fresh)
      if (active.current) {
        setHistory(previous => previous.id !== id ? previous : { ...previous, items: previous.items.map(item => fresh.includes(item.id) ? { ...item, readAt: item.readAt || new Date().toISOString() } : item) })
        refresh()
      }
    } catch { /* Leave unread; subsequent visibility updates can retry. */ }
    finally { fresh.forEach(value => readPending.current.delete(value)) }
  }, [token, refresh])
  async function loadOlder() {
    const id = selected.current
    if (!token || !id || history.id !== id || !history.nextBefore || olderLock.current) return
    olderLock.current = true; setLoadingOlder(true)
    try {
      const page = await getHistory(token, id, { before: history.nextBefore })
      if (active.current && selected.current === id) setHistory(previous => ({ ...previous, items: mergeMessages(page.items, previous.items), nextBefore: page.nextBefore }))
    } catch (err) { if (active.current && selected.current === id) setHistoryError(err.message || 'Could not load older messages') }
    finally { olderLock.current = false; if (active.current) setLoadingOlder(false) }
  }
  const summary = chatConversations.find(item => item.id === selectedConversationId) || (newFriend?.id === selectedConversationId ? newFriend : null)
  const items = history.id === selectedConversationId ? history.items : []
  const selectedConversation = summary && { ...summary, typing: typingPeer === summary.id, historyLoaded: history.loaded, online: presence.get(summary.id), messages: items, unreadMessageIds: items.filter(item => item.recipientId === userId && !item.readAt).map(item => item.id) }
  return <ChatContext.Provider value={{ connections, friendshipRevision, friendRemoved, feedbackRevision, forumInboxRevision, refreshFeedback: () => setFeedbackRevision(value => value + 1), detailsOpen, setDetailsOpen, chatConversations: chatConversations.map(item => ({ ...item, online: presence.get(item.id) })), presence, selectedConversationId, selectedConversation, messageDraft, setMessageDraft, selectConversation, openConversation, sendMessage, markRead, userId, error, historyError, sending, loadingOlder, loadOlder, hasOlder: history.id === selectedConversationId && Boolean(history.nextBefore), refresh }}>{children}</ChatContext.Provider>
}
export default function ChatProvider({ children, onOpenSidebar }) {
  const { token, accessToken, isAuthenticated, user } = useAuth()
  const session = isAuthenticated && token ? token : null
  return <SessionChat key={session || 'anonymous'} onOpenSidebar={onOpenSidebar} token={session} socketToken={accessToken} userId={user?.id}>{children}</SessionChat>
}
