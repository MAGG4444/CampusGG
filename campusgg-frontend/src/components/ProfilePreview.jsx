import { MessageCircle, UserPlus, X } from 'lucide-react'
import { useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { getPlayerPreview } from '../api/connections.js'
import { AuthContext } from '../context/authContext.js'
import { useChat } from '../context/chatContext.js'
import ChatAvatar from './chat/ChatAvatar.jsx'
import ProfileUniversity from './ProfileUniversity.jsx'
import './ProfilePreview.css'

const openDelay = 240
const closeDelay = 180
const viewportGap = 10
const relationshipLabels = {
  friend: 'Already friends',
  outgoing: 'Request sent',
  incoming: 'Friend request received',
}

function positionPreview(anchor, panel) {
  const { left, top, bottom } = anchor.getBoundingClientRect()
  const { width, height } = panel.getBoundingClientRect()
  const below = bottom + viewportGap
  const above = top - height - viewportGap
  const y = below + height <= window.innerHeight - viewportGap ? below : above
  panel.style.left = `${Math.max(viewportGap, Math.min(left, window.innerWidth - width - viewportGap))}px`
  panel.style.top = `${Math.max(viewportGap, Math.min(y, window.innerHeight - height - viewportGap))}px`
}

export default function ProfilePreview({ person, children, requestFriend, avatarClassName = 'profile-preview-trigger' }) {
  const { user, token } = useContext(AuthContext) ?? {}
  const { connections, friendshipRevision, openConversation } = useChat() ?? {}
  const { id, name, profilePictureVersion } = person
  const panelId = useId()
  const anchor = useRef(null)
  const panel = useRef(null)
  const timer = useRef(null)
  const pinned = useRef(false)
  const restoreFocus = useRef(false)
  const sendLock = useRef(false)
  const [open, setOpen] = useState(false)
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [sending, setSending] = useState(false)
  const [requestError, setRequestError] = useState('')
  const enabled = Boolean(token && user?.id && id && user.id !== id)
  const avatar = children ?? <ChatAvatar name={name} userId={id} profilePictureVersion={profilePictureVersion} size="small" />

  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    if (!open || !enabled) return undefined
    const controller = new AbortController()
    getPlayerPreview(token, id, controller.signal).then(profile => {
      if (!controller.signal.aborted) setResult({ token, id, profile })
    }).catch(() => {
      if (!controller.signal.aborted) setResult(current =>
        current?.token === token && current.id === id && current.profile ? current : { token, id, error: true }
      )
    })
    return () => controller.abort()
  }, [open, enabled, token, id, attempt, friendshipRevision])

  useLayoutEffect(() => {
    if (!open) return undefined
    const target = anchor.current
    const card = panel.current
    if (!target || !card) return undefined
    const position = () => positionPreview(target, card)
    position()
    const observer = new ResizeObserver(position)
    observer.observe(card)
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [open])

  if (!enabled) return children ? <span className={avatarClassName}>{avatar}</span> : avatar

  function show() {
    const card = panel.current
    if (!card || card.matches(':popover-open')) return
    if (result?.error) setResult(null)
    setRequestError('')
    card.showPopover()
    positionPreview(anchor.current, card)
  }

  function hide() {
    if (panel.current.matches(':popover-open')) panel.current.hidePopover()
  }

  function hoverIn(event) {
    if (event.pointerType === 'touch') return
    clearTimeout(timer.current)
    timer.current = setTimeout(show, openDelay)
  }

  function hoverOut() {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      if (!pinned.current && !sendLock.current && !panel.current?.matches(':focus-within')) hide()
    }, closeDelay)
  }

  function toggle() {
    clearTimeout(timer.current)
    if (pinned.current) {
      hide()
      return
    }
    pinned.current = true
    restoreFocus.current = true
    show()
    panel.current.querySelector('.profile-preview-close').focus({ preventScroll: true })
  }

  function handleToggle(event) {
    const visible = event.newState === 'open'
    setOpen(visible)
    if (visible) return
    pinned.current = false
    if (restoreFocus.current && (document.activeElement === document.body || panel.current.contains(document.activeElement))) {
      anchor.current.focus({ preventScroll: true })
    }
    restoreFocus.current = false
  }

  const currentResult = result?.token === token && result?.id === id ? result : null
  const profile = currentResult?.profile
  const relationship = ['friend', 'incoming', 'outgoing'].find(status =>
    connections?.[status === 'friend' ? 'friends' : status]?.some(player => player.id === id)
  ) ?? profile?.relationship
  const canRequest = connections?.status === 'ready' && Boolean(connections.requestFriend)

  async function addFriend() {
    if (!canRequest || relationship !== 'none' || sendLock.current) return
    sendLock.current = true
    setSending(true)
    setRequestError('')
    try {
      if (!await (requestFriend ?? connections.requestFriend)(profile)) throw new Error('Could not send friend request.')
    } catch (error) {
      setRequestError(error.message || 'Could not send friend request.')
      connections.refresh()
    } finally {
      sendLock.current = false
      setSending(false)
    }
  }

  return (
    <span className="profile-preview">
      <button ref={anchor} type="button" className={avatarClassName}
        aria-label={`Preview ${name}’s profile`} aria-haspopup="dialog" aria-expanded={open} aria-controls={panelId}
        onPointerEnter={hoverIn} onPointerLeave={hoverOut} onClick={toggle}>
        {avatar}
      </button>
      <span id={panelId} ref={panel} popover="auto" role="dialog" aria-label={`${name}’s profile`}
        className="profile-preview-card" onToggle={handleToggle}
        onPointerEnter={() => clearTimeout(timer.current)} onPointerLeave={hoverOut}>
        <span className="profile-preview-heading">
          <ChatAvatar name={profile?.name || name} userId={id} profilePictureVersion={profile?.profilePictureVersion ?? profilePictureVersion} size="small" />
          <span>
            <strong>{profile?.name || name}</strong>
            {(profile?.username || person.username) && <span className="profile-preview-handle">@{profile?.username || person.username}</span>}
            <ProfileUniversity name={profile?.universityName} />
            {person.role && <span className="profile-preview-handle">{person.role === 'host' ? 'Host' : 'Member'}</span>}
          </span>
          <button type="button" className="profile-preview-close" aria-label="Close profile preview" onClick={hide}><X size={16} aria-hidden="true" /></button>
        </span>
        {profile?.bio && <span className="profile-preview-bio">{profile.bio}</span>}
        {profile?.profileGames?.length > 0 && <span className="profile-preview-games" aria-label="Games">
          {profile.profileGames.slice(0, 3).map(game => <span key={game}>{game}</span>)}
        </span>}
        <span className="profile-preview-footer">
          {currentResult?.error ? <button type="button" className="profile-preview-action" onClick={() => { setResult(null); setAttempt(value => value + 1) }}>Retry profile preview</button>
            : !profile ? <span role="status">Loading profile…</span>
              : relationship === 'none' ? <button type="button" className="profile-preview-action add-friend" disabled={!canRequest || sending} onClick={addFriend}>
                <UserPlus size={16} aria-hidden="true" /> {sending ? 'Sending…' : 'Add Friend'}
              </button> : (
                <span className="profile-preview-relationship">
                  <span role="status">{relationshipLabels[relationship]}</span>
                  {relationship === 'friend' && openConversation && (
                    <button type="button" className="profile-preview-action profile-preview-message" onClick={() => {
                      hide()
                      openConversation(profile)
                    }}><MessageCircle size={16} aria-hidden="true" /> Message</button>
                  )}
                </span>
              )}
          {requestError && <span role="alert">{requestError}</span>}
          {profile && relationship === 'none' && connections?.status === 'error' && (
            <button type="button" className="profile-preview-retry" onClick={connections.refresh}>Retry connection status</button>
          )}
        </span>
      </span>
    </span>
  )
}
