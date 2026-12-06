import CountBadge from './CountBadge.jsx'
import { MessageCircle, PanelRightClose, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useChat } from '../context/chatContext.js'

import { friendsPress } from '../utils/friendsPress.js'
import FriendProfile from './FriendProfile.jsx'
import ConversationSearch from './chat/ConversationSearch.jsx'
import ConversationList from './chat/ConversationList.jsx'
import ConnectionConversation from './ConnectionConversation.jsx'
import '../pages/Chat.css'
import './ConnectionSidebar.css'

export default function ConnectionSidebar({ isOpen, onToggle }) {
  const ToggleIcon = isOpen ? PanelRightClose : MessageCircle
  const action = isOpen ? 'Close messages' : 'Open messages'
  const [search, setSearch] = useState('')
  const profileButtonRef = useRef(null)
  const searchRef = useRef(null)
  const panelRef = useRef(null)
  const toggleRef = useRef(null)
  const { detailsOpen, setDetailsOpen, chatConversations, selectedConversationId, selectedConversation, messageDraft,
    setMessageDraft, selectConversation, sendMessage, userId, markRead, error, historyError, sending, hasOlder, loadOlder, loadingOlder } = useChat()
  const slideRef = useRef(null)
  const bodyRef = useRef(null)
  const copyRef = useRef(null)
  const listScroll = useRef(0)
  const backId = useRef(null)
  const motion = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  function clearCopy() {
    copyRef.current?.remove()
    copyRef.current = null
  }
  function snapshot(node) {
    clearCopy()
    if (!node || !motion()) return null
    const copy = node.cloneNode(true)
    copy.inert = true
    copy.setAttribute('aria-hidden', 'true')
    copy.removeAttribute('id')
    copy.querySelectorAll('[id]').forEach(child => child.removeAttribute('id'))
    copy.classList.add('sidebar-snapshot')
    node.parentElement.append(copy)
    for (const selector of ['.chat-history', '.conversation-list', '.find-friends-body']) {
      const original = node.querySelector(selector)
      if (original) copy.querySelector(selector).scrollTop = original.scrollTop
    }
    copyRef.current = copy
    return copy
  }
  useLayoutEffect(() => {
    if (!isOpen) return
    if (selectedConversationId || !backId.current) return
    const id = backId.current
    backId.current = null
    const list = bodyRef.current?.querySelector('.conversation-list')
    if (list) list.scrollTop = listScroll.current
    const origin = bodyRef.current?.querySelector(`[data-conversation-id="${CSS.escape(id)}"]`)
    ;(origin || searchRef.current)?.focus({ preventScroll: true })
  }, [isOpen, selectedConversationId])
  useEffect(() => () => { clearCopy(); slideRef.current?.cancel() }, [])
  const unreadCount = chatConversations.reduce((total, conversation) => total + (conversation.unreadCount || 0), 0)
  const filtered = chatConversations.filter((conversation) =>
    conversation.username.toLowerCase().includes(search.trim().toLowerCase()))

  function toggleSidebar() {
    backId.current = null
    listScroll.current = 0
    slideRef.current?.cancel()
    if (!isOpen) {
      clearCopy()
      onToggle()
      requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }))
    } else {
      snapshot(panelRef.current)
      selectConversation(null)
      setSearch('')
      onToggle()
      toggleRef.current?.focus({ preventScroll: true })
    }
  }

  function closeProfile() {
    setDetailsOpen(false)
    requestAnimationFrame(() => profileButtonRef.current?.focus())
  }

  function changeConversation(id) {
    const forward = id != null
    if (forward) listScroll.current = bodyRef.current.querySelector('.conversation-list')?.scrollTop ?? 0
    else backId.current = selectedConversationId

    slideRef.current?.cancel()
    const copy = snapshot(bodyRef.current)
    selectConversation(id)
    if (!copy) return
    const timing = { duration: 230, easing: 'ease-out' }
    const center = { transform: 'translateX(0)' }
    const left = { transform: 'translateX(-100%)' }
    const right = { transform: 'translateX(100%)' }
    const exit = copy.animate([center, forward ? left : right], { ...timing, fill: 'forwards' })
    exit.onfinish = () => {
      if (copyRef.current === copy) clearCopy()
    }
    slideRef.current = bodyRef.current.animate([forward ? right : left, center], timing)
  }

  return (
    <div className="connection-sidebar-motion"
      onTransitionEnd={event => { if (!isOpen && event.target === event.currentTarget) clearCopy() }}>
      <button
        className="connection-sidebar-toggle"
        ref={toggleRef}
        type="button"
        aria-controls="connection-sidebar"
        aria-expanded={isOpen}
        aria-label={action}
        aria-describedby={!isOpen && unreadCount > 0 ? 'sidebar-unread-count' : undefined}
        title={action}
        onClick={toggleSidebar}
      >
        <ToggleIcon size={18} strokeWidth={2.4} aria-hidden="true" />
        <CountBadge count={unreadCount} hidden={isOpen} cap={99} className="connection-toggle-badge" />
        {!isOpen && unreadCount > 0 && <>
          <span id="sidebar-unread-count" className="sr-only">{unreadCount} unread messages</span>
        </>}
      </button>
      <aside
        className="connection-sidebar"
        id="connection-sidebar"
        inert={!isOpen}
        aria-hidden={!isOpen}
        aria-label="Direct messages"
      >
        {isOpen && <div className="connection-chat" {...(detailsOpen && friendsPress)} ref={panelRef} tabIndex={-1}>
          <header className="connection-sidebar-header">
            <MessageCircle size={20} strokeWidth={2} aria-hidden="true" />
            <h2>Messages</h2>
            {detailsOpen && selectedConversation && <button type="button" aria-label="Close friend profile"
              className="connection-icon-button" onClick={closeProfile}><X size={18} /></button>}
          </header>
          {(error || historyError) && <p role="alert">{historyError || error}</p>}
          <div className="sidebar-viewport"><div className="sidebar-screen" ref={bodyRef}>
           {selectedConversation && detailsOpen ? <FriendProfile key={selectedConversation.id} id={selectedConversation.id} sidebar
            onClose={closeProfile} />
            : selectedConversation ? <ConnectionConversation key={selectedConversation.id} conversation={selectedConversation}
            currentUserId={userId} draft={messageDraft} setDraft={setMessageDraft} sendMessage={sendMessage}
            onReadMessages={markRead} sending={sending} onLoadOlder={hasOlder ? loadOlder : undefined} loadingOlder={loadingOlder}
            onBack={() => changeConversation(null)} onProfile={() => setDetailsOpen(true)} profileButtonRef={profileButtonRef} profileOpen={false} /> : <>
            <ConversationSearch id="sidebar-conversation-search" inputRef={searchRef} value={search} onChange={setSearch} />
            <ConversationList conversations={filtered} selectedId={selectedConversationId}
              onSelect={changeConversation} hasSearchQuery={Boolean(search.trim())} />
          </>}</div></div>
        </div>}
      </aside>
    </div>
  )
}
