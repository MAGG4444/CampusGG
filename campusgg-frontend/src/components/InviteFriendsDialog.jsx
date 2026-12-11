import { useEffect, useRef, useState } from 'react'
import { Check, Clock3, LoaderCircle, Search, Send, X } from 'lucide-react'
import { sendLobbyInvitation } from '../api/lobbyInvitations.js'
import { useChat } from '../context/chatContext.js'
import { groupInviteFriends } from '../utils/lobbyInvites.js'
import ChatAvatar from './chat/ChatAvatar.jsx'
import { useNotifications } from './notifications/useNotifications.js'
import './InviteFriendsDialog.css'

function FriendGroup({ title, friends, selected, sent, disabled, onToggle }) {
  if (!friends.length) return null
  return <section className="invite-group" aria-label={title}>
    <h3>{title}</h3>
    {friends.map(friend => {
      const invited = sent.includes(friend.id)
      const checked = selected.includes(friend.id)
      const Row = invited ? 'div' : 'label'
      return <Row key={friend.id} className="invite-friend-row" data-selected={checked}>
        <ChatAvatar name={friend.name} userId={friend.id} profilePictureVersion={friend.profilePictureVersion} size="small" />
        <span className="invite-friend-identity"><strong>{friend.name}</strong><small>@{friend.username}</small></span>
        {invited ? <span className="invite-sent"><Check size={15} aria-hidden="true" /> Invited</span> : <>
          <input type="checkbox" checked={checked} disabled={disabled}
            onChange={() => onToggle(friend.id)} aria-label={`Invite ${friend.name}`} />
          <span className="invite-choice" aria-hidden="true"><Check size={14} /></span>
        </>}
      </Row>
    })}
  </section>
}

export default function InviteFriendsDialog({ lobbyId, lobbyName, token, participants, full, onClose }) {
  const dialog = useRef(null)
  const list = useRef(null)
  const busy = useRef(false)
  const mounted = useRef(false)
  const pressedBackdrop = useRef(false)
  const { connections, chatConversations } = useChat()
  const { addNotification } = useNotifications()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState([])
  const [sent, setSent] = useState([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [closing, setClosing] = useState(false)
  const { friends, status } = connections
  const { recent, others } = groupInviteFriends(friends, chatConversations, participants, query)
  const members = new Set(participants.map(person => person.id))
  const recipients = friends.filter(person => selected.includes(person.id) && !members.has(person.id) && !sent.includes(person.id))

  useEffect(() => {
    const element = dialog.current
    const trigger = document.activeElement
    mounted.current = true
    element.showModal()
    return () => {
      mounted.current = false
      if (element.open) element.close()
      if (trigger?.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (!closing) return
    let cancelled = false
    const animations = dialog.current.getAnimations?.() ?? []
    Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (!cancelled) onClose()
    })
    return () => { cancelled = true }
  }, [closing, onClose])

  function dismiss() {
    if (!busy.current) setClosing(true)
  }

  function toggle(id) {
    setSelected(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id])
  }

  function search(event) {
    const value = event.target.value
    // Keep the search field and send button in place as the result list narrows.
    if (!query && value && status === 'ready') list.current.style.setProperty('--invite-search-height', `${list.current.offsetHeight}px`)
    if (!value) list.current.style.removeProperty('--invite-search-height')
    setQuery(value)
  }

  async function submit(event) {
    event.preventDefault()
    if (busy.current || closing || full || !recipients.length) return
    busy.current = true
    setSending(true)
    setError('')
    const results = await Promise.allSettled(recipients.map(friend => sendLobbyInvitation(token, friend.id, lobbyId)))
    if (!mounted.current) return
    const succeeded = []
    const failures = []
    results.forEach((result, index) => {
      const person = recipients[index]
      if (result.status === 'fulfilled') succeeded.push(person.id)
      else failures.push(`${person.name}: ${result.reason?.message || 'Unable to send invite.'}`)
    })
    if (succeeded.length) {
      setSent(current => [...current, ...succeeded])
      setSelected(current => current.filter(id => !succeeded.includes(id)))
      addNotification({
        type: 'success', title: succeeded.length === 1 ? 'Lobby invitation sent' : 'Lobby invitations sent',
        message: `${succeeded.length} ${succeeded.length === 1 ? 'friend invited' : 'friends invited'} to ${lobbyName}.`,
      })
    }
    setError(failures.join(' · '))
    busy.current = false
    setSending(false)
  }

  const groupProps = { selected, sent, disabled: sending || closing || full, onToggle: toggle }
  return <dialog ref={dialog} className="invite-friends-dialog" data-closing={closing}
    aria-labelledby="invite-friends-title" aria-describedby="invite-lobby-name"
    onCancel={event => { event.preventDefault(); dismiss() }}
    onPointerDown={event => { pressedBackdrop.current = event.target === event.currentTarget }}
    onClick={event => { if (pressedBackdrop.current && event.target === event.currentTarget) dismiss() }}>
    <form onSubmit={submit}>
      <header className="invite-header">
        <div className="invite-heading-copy">
          <h2 id="invite-friends-title">Invite Friends</h2>
          <p className="invite-lobby-name" id="invite-lobby-name">{lobbyName}</p>
        </div>
        <button className="invite-close" type="button" aria-label="Close invitations" onClick={dismiss} disabled={sending}>
          <X size={19} aria-hidden="true" />
        </button>
      </header>
      <label className="invite-search">
        <Search size={17} aria-hidden="true" />
        <input type="search" aria-label="Search friends" placeholder="Search friends" value={query} onChange={search} />
      </label>
      <div ref={list} className="invite-friends-list">
        {status === 'idle' && <p className="invite-empty" role="status">Loading friends…</p>}
        {status === 'error' && <div className="invite-error" role="alert">
          Couldn’t refresh your friends. <button type="button" className="invite-retry" onClick={connections.refresh}>Retry</button>
        </div>}
        {full && <p className="invite-error" role="status">This lobby is full.</p>}
        {error && <p className="invite-error" role="alert">{error}</p>}
        <FriendGroup title="Recent chats" friends={recent} {...groupProps} />
        <FriendGroup title={recent.length ? 'More friends' : 'Friends'} friends={others} {...groupProps} />
        {status === 'ready' && !recent.length && !others.length && <p className="invite-empty" role="status">
          {query.trim() ? 'No friends match your search.' : friends.length ? 'All your friends are already in this lobby.' : 'Add friends to invite them to your lobby.'}
        </p>}
      </div>
      <footer className="invite-footer">
        <span className="invite-expiry"><Clock3 size={15} aria-hidden="true" /> Invites expire in 1 hour</span>
        <button className="invite-submit" type="submit" disabled={sending || closing || full || !recipients.length} aria-busy={sending}>
          {sending ? <LoaderCircle size={16} aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
          {sending ? 'Sending…' : recipients.length ? `Send ${recipients.length === 1 ? 'invite' : 'invites'} (${recipients.length})` : 'Send invites'}
        </button>
      </footer>
    </form>
  </dialog>
}
