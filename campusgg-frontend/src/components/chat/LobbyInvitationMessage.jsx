import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth.js'
import { useJoinedLobbies } from '../../context/useJoinedLobbies.js'
import { useChat } from '../../context/chatContext.js'
import { useNotifications } from '../notifications/useNotifications.js'
import { acceptLobbyInvitation } from '../../api/lobbyInvitations.js'
import { friendsPress } from '../../utils/friendsPress.js'
import { invitationStatus, remainingInvitationMinutes } from '../../utils/lobbyInvitation.js'
import '../InviteFriendsDialog.css'

export default function LobbyInvitationMessage({ message, sentByCurrentUser }) {
  const { token } = useAuth()
  const { refreshMemberships } = useJoinedLobbies()
  const { refresh } = useChat()
  const { addNotification } = useNotifications()
  const navigate = useNavigate()
  const [now, setNow] = useState(Date.now)
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmation, setConfirmation] = useState(null)
  const confirmationId = useId()
  const joinButton = useRef(null)
  const panel = useRef(null)
  const stayButton = useRef(null)
  const returnFocus = useRef(false)
  const lock = useRef(false)
  const { invitation } = message
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const status = invitationStatus(invitation, now, accepted)
  const expanded = Boolean(confirmation) && status === 'pending'
  useLayoutEffect(() => {
    if (!expanded) {
      if (returnFocus.current) joinButton.current?.focus({ preventScroll: true })
      returnFocus.current = false
      return
    }
    stayButton.current?.focus({ preventScroll: true })
    const history = panel.current.closest('.chat-history')
    if (!history) return
    const bounds = panel.current.getBoundingClientRect()
    const top = history.getBoundingClientRect().top + history.clientTop
    const bottom = top + history.clientHeight
    const delta = bounds.top < top ? bounds.top - top : Math.max(0, bounds.bottom - bottom)
    if (delta) history.scrollBy({ top: delta, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }, [expanded])
  function stay() {
    returnFocus.current = true
    setConfirmation(null)
    setError('')
  }
  async function join(confirmed) {
    if (lock.current || sentByCurrentUser || !token || invitationStatus(invitation, Date.now(), accepted) !== 'pending') return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await acceptLobbyInvitation(token, invitation.lobbyId, message.id, { confirmation: confirmed })
      setAccepted(true)
      refresh()
      // The join has already succeeded even if the refresh temporarily fails.
      try { await refreshMemberships() } catch { /* Lobby detail refreshes membership. */ }
      addNotification({ type: 'success', title: 'Joined lobby', message: 'You accepted the lobby invitation.' })
      navigate(`/lobby/${encodeURIComponent(invitation.lobbyId)}`)
    } catch (err) {
      if (err.status === 409 && err.data?.confirmation) {
        setConfirmation(err.data.confirmation)
        if (confirmed) setError('Your lobby situation changed. Please confirm again.')
      } else {
        setConfirmation(null)
        setError(err.message || 'Unable to join lobby.')
      }
      refresh()
    } finally { lock.current = false; setBusy(false) }
  }
  const snapshot = message.text.replace(/^Lobby invitation: /, '')
  const separator = snapshot.lastIndexOf(' · ')
  const name = separator < 0 ? snapshot : snapshot.slice(0, separator)
  const game = separator < 0 ? '' : snapshot.slice(separator + 3)
  const statusText = status === 'accepted' ? 'Invitation Accepted' : status === 'expired' ? 'Invitation Expired' : `Expires in ${remainingInvitationMinutes(invitation, now)} min`
  return <div className="chat-message-bubble chat-lobby-invitation" {...friendsPress}>
    <header>
      <span className="invitation-label">Lobby Invitation</span>
      <strong className="invitation-name">{name}</strong>
      <small>{game && `${game} · `}{statusText}</small>
    </header>
    {!sentByCurrentUser && !expanded && status === 'pending' && <button type="button" className="invitation-primary" ref={joinButton} disabled={!token || busy} onClick={() => join(null)}>{busy ? 'Joining…' : 'Join Lobby'}</button>}
    {expanded && <section ref={panel} className="invitation-confirmation" aria-labelledby={confirmationId} aria-live="polite">
      <strong id={confirmationId}>Switch lobbies?</strong>
      <p id={confirmationId + '-detail'} className={confirmation.consequence === 'leave' ? undefined : 'invitation-warning'}>{confirmation.consequence === 'transfer' ? `Host ownership in ${confirmation.currentLobbyName} will transfer.`
        : confirmation.consequence === 'close' ? `${confirmation.currentLobbyName} will close when you leave.`
          : `You’ll leave ${confirmation.currentLobbyName}.`}</p>
      <div className="invitation-switch-actions">
        <button type="button" ref={stayButton} aria-describedby={confirmationId + '-detail'} disabled={busy} onClick={stay}>Stay Here</button>
        <button type="button" className="invitation-primary" disabled={busy} onClick={() => join(confirmation)}>Leave and Join</button>
      </div>
    </section>}
    {confirmation && status === 'expired' && !error && <p role="alert">This invitation has expired.</p>}
    {error && <p role="alert">{error}</p>}
  </div>
}
