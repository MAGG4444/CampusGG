import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Flag, MessageCircle, ThumbsUp } from 'lucide-react'
import { useAuth } from '../context/useAuth.js'
import { useChat } from '../context/chatContext.js'
import { changeConnection } from '../api/connections.js'
import { request } from '../api/request.js'
import { useForumChannels } from '../context/forumChannelsContext.js'
import { channelForGame } from '../utils/channelPresentation.js'
import ChannelLogo from './ChannelLogo.jsx'
import ChatAvatar from './chat/ChatAvatar.jsx'
import ConfirmationModal from './ConfirmationModal.jsx'
import FriendGameServices from './FriendGameServices.jsx'
import ReportDialog from './ReportDialog.jsx'

export default function FriendProfile({ id, listPerson, sidebar, onClose, findFriendsAction }) {
  const { token } = useAuth()
  const channels = useForumChannels()?.channels ?? []
  const { presence, openConversation, friendRemoved, feedbackRevision, refreshFeedback, friendshipRevision } = useChat()
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState(null)
  const person = feedback ?? listPerson
  const [rollingFrom, setRollingFrom] = useState(null)
  const [feedbackError, setFeedbackError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState(null)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const path = `/connections/${encodeURIComponent(id)}`
  useEffect(() => {
    const controller = new AbortController()
    request(path + '/profile', { token, signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) {
          setFeedback(data)
          setFeedbackError('')
        }
      })
      .catch(err => {
        if (!controller.signal.aborted) {
          setFeedback(null)
          setFeedbackError(err.message)
        }
      })
    return () => controller.abort()
  }, [path, token, feedbackRevision, friendshipRevision])

  async function mutate(operation, showError = setError) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try { await operation() } catch (err) { showError(err.message || 'Request failed.') }
    finally { lock.current = false; setBusy(false) }
  }
  function endorse() {
    return mutate(async () => {
      setRollingFrom(null)
      const data = await request(path + '/endorsement', { method: 'PUT', token, body: JSON.stringify({ endorsed: !feedback.endorsed }) })
      if (!feedback.endorsed && data.endorsed && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setRollingFrom(feedback.total)
      }
      setFeedback(data)
      setFeedbackError('')
      refreshFeedback()
    }, setFeedbackError)
  }
  function remove() {
    return mutate(async () => {
      await changeConnection(token, id, 'remove')
      setDialog(null)
      onClose()
      friendRemoved(id)
    })
  }
  const celebrating = rollingFrom !== null && feedback?.endorsed
  const maximumToggleCount = feedback ? feedback.total + (feedback.endorsed ? 0 : 1) : 0
  return <div className="find-friends" id={sidebar ? 'connection-profile-drawer' : undefined}>
    {!sidebar && <header className="find-friends-header">
      <button type="button" className="chat-mobile-back" aria-label="Return to friends" onClick={onClose}><ArrowLeft size={18} /></button>
      <h2>Friend Profile</h2>
      {findFriendsAction}
    </header>}
    <div className="find-friends-body">
      {error && (dialog !== 'remove' || !person) && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {person ? <section className="selected-friend-profile">
        <header className="friend-identity">
          <ChatAvatar name={person.name} userId={person.id} profilePictureVersion={person.profilePictureVersion} online={presence?.get(id)} size="profile" />
          <div className="friend-identity-name"><h3>{person.name}</h3><p>@{person.username}</p></div>
          <div className="connection-actions friend-contact">
            <button className="friend-message" type="button" onClick={sidebar ? onClose : () => openConversation(person)}>
              <MessageCircle size={16} aria-hidden="true" /> Message
            </button>
          </div>
          <div className="profile-tools">
            <button type="button" aria-label={feedback ? `Good Player, ${feedback.total} endorsements` : 'Good Player'}
              data-endorsement="" title="Good Player" aria-pressed={feedback?.endorsed} disabled={busy || !feedback} onClick={endorse}>
              <span className="endorsement-icon" aria-hidden="true">
                <ThumbsUp size={17} className={celebrating ? 'endorsement-bounce' : undefined}
                  onAnimationEnd={() => setRollingFrom(null)} />
                {celebrating && Array.from({ length: 8 }, (_, index) =>
                  <i key={index} className="endorsement-particle" style={{ '--angle': `${index * 45}deg` }} />)}
              </span>
              <span className="endorsement-count" aria-hidden="true" style={{ width: `${String(maximumToggleCount).length}ch` }}>
                {celebrating && <span className="endorsement-outgoing">{rollingFrom}</span>}
                <span className={celebrating ? 'endorsement-incoming' : undefined}>{feedback?.total}</span>
              </span>
            </button>
            <button type="button" aria-label="Report User" title="Report User" onClick={event => setDialog({ userId: id, username: person.username, focus: event.currentTarget })}><Flag size={17} /></button>
          </div>
          {feedbackError && <small className="profile-feedback-error" role="alert">Good Player unavailable. {feedbackError}</small>}
        </header>
        <section><h3>Bio</h3><p>{person.bio || (person.bio == null && !feedback && !feedbackError ? 'Loading bio...' : 'No bio yet.')}</p></section>
        <section>
          <h3>Game Profile</h3>
          {person.gamingProfiles?.length ? (
            <ul className="friend-game-grid">
              {person.gamingProfiles.map(profile => (
                <li key={profile.game}>
                  <h4 className="friend-game-name">
                    <ChannelLogo channel={channelForGame(channels, profile.game)} small />
                    {profile.game}
                  </h4>
                  <dl className="friend-game-facts">
                    {profile.preferredRoles?.length > 0 && <div><dt>Preferred roles</dt><dd>{profile.preferredRoles.join(', ')}</dd></div>}
                    {profile.experienceLevel && <div><dt>Experience</dt><dd>{profile.experienceLevel}</dd></div>}
                  </dl>
                </li>
              ))}
            </ul>
          ) : <p>{!person.gamingProfiles && !feedback && !feedbackError ? 'Loading game profiles...' : 'No game profiles yet.'}</p>}
        </section>
        {feedback && <FriendGameServices key={id} userId={id} token={token} steamLinked={feedback.steamLinked} />}
        <footer className="connection-actions">
          <button className="remove-friend" type="button" disabled={busy} onClick={() => { setError(''); setDialog('remove') }}>Remove Friend</button>
        </footer>
      </section> : feedbackError ? <p role="alert">{feedbackError}</p> : <p role="status">Loading friend profile...</p>}
    </div>
    {dialog === 'remove' && person && <ConfirmationModal title="Remove Friend" destructive confirmLabel="Remove Friend" busy={busy} error={error}
      message={`Remove @${person.username} from your friends? Your chat history with this user will be permanently deleted and cannot be recovered.`}
      onCancel={() => { setDialog(null); setError('') }} onConfirm={remove} />}
    {dialog?.userId && <ReportDialog target={dialog} onCancel={() => setDialog(null)} onSubmit={async body => {
      await request(path + '/report', { token, method: 'POST', body: JSON.stringify(body) })
      setNotice('Report submitted.')
    }} />}
  </div>
}
