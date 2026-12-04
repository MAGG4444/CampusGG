import { useEffect, useRef, useState } from 'react'
import { getConnections } from '../api/connections.js'
import { sendLobbyInvitation } from '../api/lobbyInvitations.js'
import { useNotifications } from './notifications/useNotifications.js'
import './InviteFriendsDialog.css'

export default function InviteFriendsDialog({ lobbyId, lobbyName, token, participants, onClose }) {
  const dialog = useRef(null)
  const busy = useRef(false)
  const { addNotification } = useNotifications()
  const [friends, setFriends] = useState(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState([])
  const [sent, setSent] = useState([])
  const [sending, setSending] = useState(false)
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => { if (element.open) element.close() }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    getConnections(token, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setFriends(result.friends) })
      .catch(err => { if (!controller.signal.aborted) setError(err.message || 'Could not load friends.') })
    return () => controller.abort()
  }, [token])
  const memberIds = new Set(participants.map(person => person.id))
  const visible = (friends || []).filter(person => !memberIds.has(person.id) && `${person.name} ${person.username}`.toLowerCase().includes(query.trim().toLowerCase()))
  const eligible = selected.filter(id => !memberIds.has(id) && !sent.includes(id))
  function toggle(id) {
    setSelected(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id])
  }
  async function submit(event) {
    event.preventDefault()
    if (busy.current || !eligible.length) return
    busy.current = true
    setSending(true)
    setError('')
    const results = await Promise.allSettled(eligible.map(id => sendLobbyInvitation(token, id, lobbyId)))
    const succeeded = eligible.filter((_, index) => results[index].status === 'fulfilled')
    const failed = results.flatMap((result, index) => result.status === 'rejected' ? [`${friends.find(person => person.id === eligible[index])?.name || 'Friend'}: ${result.reason.message || 'Unable to invite'}`] : [])
    setSent(previous => [...previous, ...succeeded])
    setSelected(previous => previous.filter(id => !succeeded.includes(id)))
    if (succeeded.length) addNotification({ type: 'success', title: 'Lobby invitations sent', message: `${succeeded.length} friend(s) invited. Invitations expire after one hour.` })
    setError(failed.join(' · '))
    busy.current = false
    setSending(false)
  }
  return <dialog ref={dialog} className="invite-friends-dialog" aria-labelledby="invite-friends-title" onCancel={event => { event.preventDefault(); if (!busy.current) onClose() }}>
    <form onSubmit={submit}>
      <header><h2 id="invite-friends-title">Invite Friends</h2><p>{lobbyName} · Invitations expire in one hour.</p></header>
      <input type="search" aria-label="Search friends" placeholder="Search friends" value={query} onChange={event => setQuery(event.target.value)} />
      {error && <p role="alert">{error}</p>}
      <div className="invite-friends-list">
        {!friends && !error && <p role="status">Loading friends…</p>}
        {friends && !visible.length && <p>No eligible friends found.</p>}
        {visible.map(person => <label key={person.id} className="invite-friend-row"><span><strong>{person.name}</strong><small>@{person.username}</small></span><span>{sent.includes(person.id) ? 'Invited' : <input type="checkbox" checked={selected.includes(person.id)} disabled={sending} onChange={() => toggle(person.id)} aria-label={`Invite ${person.name}`} />}</span></label>)}
      </div>
      <footer><button type="button" disabled={sending} onClick={onClose}>Close</button><button type="submit" disabled={sending || !eligible.length}>{sending ? 'Sending…' : `Send Invitations (${eligible.length})`}</button></footer>
    </form>
  </dialog>
}
