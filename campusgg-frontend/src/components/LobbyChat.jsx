import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import DelayedPlaceholder from './DelayedPlaceholder.js'
import ChatAvatar from './chat/ChatAvatar.jsx'
import MessageText from './chat/MessageText.jsx'
import TypingIndicator from './chat/TypingIndicator.jsx'
import { ArrowUp, MessagesSquare } from 'lucide-react'
import { loadLobbyMessages, loadLobbyReadState, markLobbyMessageRead, sendLobbyMessage } from '../api/lobbyChat.js'
import { useLobbyTyping } from '../hooks/useLobbyTyping.js'
import { observeUnreadDivider, isGroupedMessage, isNearBottom, newMessageIds, shouldSendOnKey, uniqueMessages } from '../utils/lobbyChatView.js'

export default function LobbyChat({ lobbyId, token, socketToken, isMember, userId }) {
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [refreshError, setRefreshError] = useState('')
  const [failedMessages, setFailedMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [unreadIds, setUnreadIds] = useState([])
  const [boundaryId, setBoundaryId] = useState(null)
  const [jumped, setJumped] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [enteringIds, setEnteringIds] = useState(() => new Set())
  const { names: typingNames, publish: typingSignal } = useLobbyTyping(lobbyId, isMember ? socketToken : null, userId)
  const typingLabel = typingNames.length > 2 ? `${typingNames.length} players are typing`
    : typingNames.length === 2 ? `${typingNames.join(' and ')} are typing`
      : typingNames.length === 1 ? `${typingNames[0]} is typing` : ''
  const historyRef = useRef(null)
  const dividerRef = useRef(null)
  const positioned = useRef(false)
  const reloadRef = useRef(null)
  const textareaRef = useRef(null)
  const composingRef = useRef(false)
  const pendingMessages = useRef([])
  const nearBottomRef = useRef(true)
  const initializedRef = useRef(false)
  const knownIdsRef = useRef(new Set())
  const unreadRef = useRef([])
  const viewedRef = useRef(new Set())
  const reviewingRef = useRef(false)
  const scrollIntentRef = useRef(0)
  const markingRef = useRef(false)
  const scrollAfterRenderRef = useRef(false)
  const sentVersionRef = useRef(0)

  function receiveMessages(result, hadUnread) {
    const ids = newMessageIds(knownIdsRef.current, result)
    if (initializedRef.current && ids.length > 0) {
      setEnteringIds(current => new Set([...current, ...ids]))
    }
    if (!initializedRef.current || (ids.length > 0 && nearBottomRef.current && !hadUnread)) {
      if (!reviewingRef.current && nearBottomRef.current) scrollAfterRenderRef.current = true
    }
    initializedRef.current = true
    result.forEach((message) => knownIdsRef.current.add(message.id))
    setMessages(result)
  }

  useEffect(() => {
    if (!isMember || !token) return undefined
    let active = true
    let pending = false
    let refreshAgain = false
    let timer
    let controller
    async function refresh() {
      if (!active) return
      if (pending) { refreshAgain = true; return }
      window.clearTimeout(timer)
      pending = true
      const version = sentVersionRef.current
      controller = new AbortController()
      try {
        const [result, readState] = await Promise.all([
          loadLobbyMessages(lobbyId, token, controller.signal),
          loadLobbyReadState(lobbyId, token, controller.signal),
        ])
        if (!Array.isArray(result)) throw new Error('Invalid Lobby Chat response.')
        if (!Array.isArray(readState.unreadMessageIds)) throw new Error('Invalid unread state.')
        if (active && version === sentVersionRef.current) {
          const hadUnread = unreadRef.current.length > 0
          if (!markingRef.current) {
            unreadRef.current = readState.unreadMessageIds
            setUnreadIds(readState.unreadMessageIds)
            if (!initializedRef.current) setBoundaryId(readState.unreadMessageIds[0] || null)
          }
          receiveMessages(uniqueMessages(result), hadUnread); setRefreshError('')
        }
        else if (active) refreshAgain = true
      } catch (err) {
        if (active && err.name !== 'AbortError') {
          if (err.status === 401 || err.status === 403 || err.status === 404) setMessages([])
          setRefreshError(err.message || 'Unable to load messages.')
        }
      } finally {
        pending = false
        if (active) {
          setLoading(false)
          timer = window.setTimeout(refresh, refreshAgain ? 0 : 10000)
          refreshAgain = false
        }
      }
    }
    reloadRef.current = refresh
    refresh()
    return () => { active = false; reloadRef.current = null; window.clearTimeout(timer); controller?.abort() }
  }, [lobbyId, token, isMember])

  useLayoutEffect(() => {
    const history = historyRef.current
    if (history && dividerRef.current && !positioned.current) {
      positioned.current = true
      history.scrollTop += dividerRef.current.getBoundingClientRect().top - history.getBoundingClientRect().top
      scrollAfterRenderRef.current = false
      nearBottomRef.current = isNearBottom(history)
    } else if (history && scrollAfterRenderRef.current) {
      history.scrollTop = history.scrollHeight
      scrollAfterRenderRef.current = false
      nearBottomRef.current = true
    }
  }, [messages, loading])

  useLayoutEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(textarea.scrollHeight + textarea.offsetHeight - textarea.clientHeight, 112)}px`
  }, [draft])

  useEffect(() => observeUnreadDivider(historyRef.current, dividerRef.current, () => {
    if (!unreadRef.current.length) return
    reviewingRef.current = true
    setReviewing(true)
    setJumped(true)
  }), [boundaryId, loading])

  function handleScroll() {
    const near = isNearBottom(historyRef.current)
    nearBottomRef.current = near
    if (unreadRef.current.length && scrollIntentRef.current && Date.now() - scrollIntentRef.current < 1000) {
      scrollIntentRef.current = 0
      reviewingRef.current = true
      setReviewing(true)
    }
  }

  function jumpToUnread() {
    const history = historyRef.current
    const id = unreadRef.current[0]
    const first = id && history?.querySelector(`[data-message-id="${CSS.escape(id)}"]`)
    if (!history || !first) return
    reviewingRef.current = true
    setReviewing(true)
    setJumped(true)
    history.scrollTo({ top: first.offsetTop, behavior: 'auto' })
  }

  useEffect(() => {
    const history = historyRef.current
    if (!history || !unreadIds.length || !reviewing) return undefined
    let active = true
    async function persistViewed() {
      if (markingRef.current) return
      let lastViewed = null
      for (const id of unreadRef.current) {
        if (!viewedRef.current.has(id)) break
        lastViewed = id
      }
      if (!lastViewed) return
      markingRef.current = true
      try {
        await markLobbyMessageRead(lobbyId, token, lastViewed)
        if (!active) return
        const index = unreadRef.current.indexOf(lastViewed)
        unreadRef.current = unreadRef.current.slice(index + 1)
        setUnreadIds(unreadRef.current)
        if (!unreadRef.current.length) { setJumped(false); reviewingRef.current = false; setReviewing(false); viewedRef.current.clear() }
        setRefreshError('')
      } catch (error) { if (active) setRefreshError(error.message || 'Unable to save read position.') }
      finally { markingRef.current = false }
    }
    const observer = new IntersectionObserver((entries) => {
      if (!reviewingRef.current || document.visibilityState !== 'visible') return
      entries.forEach((entry) => {
        if (entry.isIntersecting) viewedRef.current.add(entry.target.dataset.messageId)
      })
      void persistViewed()
    }, { root: history, threshold: 0 })
    history.querySelectorAll('[data-message-id]').forEach((element) => observer.observe(element))
    return () => { active = false; observer.disconnect() }
  }, [messages, unreadIds, reviewing, lobbyId, token])

  async function sendPendingMessages() {
    const queue = pendingMessages.current
    setSending(true)
    while (queue.length) {
      const content = queue[0]
      try {
        const message = await sendLobbyMessage(lobbyId, token, content)
        sentVersionRef.current += 1
        if (!knownIdsRef.current.has(message.id)) {
          setEnteringIds(current => new Set([...current, message.id]))
        }
        knownIdsRef.current.add(message.id)
        if (!reviewingRef.current && nearBottomRef.current) scrollAfterRenderRef.current = true
        setMessages((current) => current.some((item) => item.id === message.id) ? current : [...current, message])
      } catch (err) {
        setFailedMessages(current => [...current, { content, error: err.message || 'Unable to send message.' }])
      }
      queue.shift()
    }
    setSending(false)
    reloadRef.current?.()
  }

  function enqueueMessage(content) {
    const queue = pendingMessages.current
    if (!isMember || !content || queue.includes(content)) return false
    queue.push(content)
    setFailedMessages(current => current.length ? current.filter(item => item.content !== content) : current)
    if (queue.length === 1) void sendPendingMessages()
    return true
  }

  function handleSend(event) {
    event.preventDefault()
    if (composingRef.current) return
    if (enqueueMessage(draft.trim())) {
      setDraft('')
      typingSignal.current?.(false)
    }
    textareaRef.current?.focus({ preventScroll: true })
  }

  return <section className="lobby-chat" aria-labelledby="lobby-chat-title">
    <header><div className="lobby-chat-heading"><MessagesSquare size={20} aria-hidden="true" /><h2 id="lobby-chat-title">Lobby Chat</h2></div></header>
    {!isMember ? <div className="lobby-chat-empty" role="status"><strong>Join this lobby to use Lobby Chat.</strong></div> : <>
      <div className="lobby-chat-history-wrap">
      <div className="lobby-chat-history" ref={historyRef} onScroll={handleScroll}
        onWheel={() => { scrollIntentRef.current = Date.now() }}
        onTouchMove={() => { scrollIntentRef.current = Date.now() }}
        onPointerDown={() => { scrollIntentRef.current = Date.now() }}
        onKeyDown={(event) => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) scrollIntentRef.current = Date.now() }}
        tabIndex={0} role="log" aria-label="Lobby messages" aria-live="polite">
        {loading ? <DelayedPlaceholder><p role="status">Loading messages...</p></DelayedPlaceholder> : messages.length === 0 ? <p>No messages yet.</p> : messages.map((message, index) => {
          const grouped = message.id !== boundaryId && isGroupedMessage(messages[index - 1], message)
          const next = messages[index + 1]
          const endsGroup = !next || next.id === boundaryId || !isGroupedMessage(message, next)
          const own = message.sender.id === userId
          const name = message.sender.displayName?.trim() || message.sender.username
          const fullTime = new Date(message.createdAt).toLocaleString()
          const shortTime = new Date(message.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
          return <div key={message.id} className={`lobby-chat-message-row ${own ? 'lobby-chat-message-row-own' : ''} ${grouped ? 'lobby-chat-message-row-grouped' : ''}`} data-message-id={message.id} data-unread-first={message.id === boundaryId ? 'true' : undefined}>
            {message.id === boundaryId && <div className="lobby-chat-unread-separator" ref={dividerRef}>New messages below</div>}
            <article className={`chat-message lobby-chat-message ${own ? 'chat-message-sent' : 'chat-message-received'}`}
              data-new={enteringIds.has(message.id)} data-group-end={endsGroup}>
              {grouped ? <span className="sr-only">{name}, {fullTime}</span> : (
                <strong className="lobby-chat-message-heading">{name}</strong>
              )}
              {endsGroup && (
                <div className="lobby-chat-message-avatar">
                  <ChatAvatar name={name} userId={message.sender.id} profilePictureVersion={message.sender.profilePictureVersion} size="small" />
                </div>
              )}
              <p className="chat-message-bubble"><MessageText text={message.content} /></p>
              {endsGroup && <time dateTime={message.createdAt} title={fullTime}>{shortTime}</time>}
            </article>
          </div>
        })}
      </div>
      <div className="lobby-chat-typing" aria-live="polite"><TypingIndicator label={typingLabel} showLabel /></div>
      {unreadIds.length > 0 && !jumped && <button type="button" className="lobby-chat-unread" onClick={jumpToUnread} aria-label={`Jump to first unread message, ${unreadIds.length} unread`}>
        <ArrowUp size={17} aria-hidden="true" /><span>{unreadIds.length} unread</span>
      </button>}
      </div>
      {refreshError && <p className="lobby-chat-error" role="alert">{refreshError}</p>}
      {failedMessages.map(({ content, error }) => <p key={content} className="lobby-chat-error" role="alert">
        {error} <q>{content}</q>{' '}
        <button type="button" onClick={() => { enqueueMessage(content); textareaRef.current?.focus({ preventScroll: true }) }}>Retry</button>
      </p>)}
      <form className="lobby-chat-composer" onSubmit={handleSend}><label className="sr-only" htmlFor="lobby-chat-message">Lobby message</label>
        <textarea ref={textareaRef} id="lobby-chat-message" placeholder="Write a message" rows={1} maxLength={2000} value={draft}
          onChange={(event) => { const value = event.target.value; setDraft(value); typingSignal.current?.(Boolean(value.trim())) }}
          onBlur={() => typingSignal.current?.(false)} onCompositionStart={() => { composingRef.current = true }}
          onCompositionEnd={() => { composingRef.current = false }} onKeyDown={(event) => {
            if (shouldSendOnKey(event.nativeEvent) && !composingRef.current) { event.preventDefault(); event.currentTarget.form?.requestSubmit() }
          }} />
        <button type="submit" aria-label={sending && !draft.trim() ? 'Sending message' : 'Send message'} disabled={!draft.trim()}>
          <ArrowUp size={19} aria-hidden="true" />
        </button></form>
    </>}
  </section>
}
