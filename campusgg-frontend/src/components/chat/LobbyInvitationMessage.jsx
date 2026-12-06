import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth.js'
import { useJoinedLobbies } from '../../context/useJoinedLobbies.js'
import { useChat } from '../../context/chatContext.js'
import { useNotifications } from '../notifications/useNotifications.js'
import { acceptLobbyInvitation } from '../../api/lobbyInvitations.js'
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
  const lock = useRef(false)
  const { invitation } = message
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const status = invitationStatus(invitation, now, accepted)
  async function join() {
    if (lock.current || sentByCurrentUser || !token || invitationStatus(invitation, Date.now(), accepted) !== 'pending') return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await acceptLobbyInvitation(token, invitation.lobbyId, message.id)
      setAccepted(true)
      refresh()
      // The join has already succeeded even if the refresh temporarily fails.
      try { await refreshMemberships() } catch { /* Lobby detail refreshes membership. */ }
      addNotification({ type: 'success', title: 'Joined lobby', message: 'You accepted the lobby invitation.' })
      navigate(`/lobby/${encodeURIComponent(invitation.lobbyId)}`)
    } catch (err) {
      setError(err.message || 'Unable to join lobby.')
      refresh()
    } finally { lock.current = false; setBusy(false) }
  }
  return <div className="chat-message-bubble chat-lobby-invitation">
    <strong>Lobby Invitation</strong>
    <p>{message.text}</p>
    {status === 'accepted' ? <small>Invitation Accepted</small> : status === 'expired' ? <small>Invitation Expired</small> : <small>Expires in {remainingInvitationMinutes(invitation, now)} min</small>}
    {!sentByCurrentUser && <button type="button" disabled={!token || busy || status !== 'pending'} onClick={join}>{busy ? 'Joining…' : status === 'accepted' ? 'Invitation Accepted' : status === 'expired' ? 'Invitation Expired' : 'Join Lobby'}</button>}
    {error && <p role="alert">{error}</p>}
  </div>
}
