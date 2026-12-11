import { Users } from 'lucide-react'
import ChannelLogo from './ChannelLogo.jsx'
import { formatLobbyCapacity } from '../utils/lobbyFeedSync.js'

function LobbyCard({ id, lobbyName, userName, details, game, skillLevel, memberCount, participantLimit, visibility, isJoined, isJoining, onJoin, onOpen, cardRef, reasons = [] }) {
  const full = Number.isInteger(memberCount) && Number.isInteger(participantLimit) && memberCount >= participantLimit
  const unavailable = !isJoined && (isJoining || full || visibility === 'private' || visibility === 'friends')
  const canPreview = !isJoined && visibility === 'friends' && Boolean(onOpen)
  const gameLabel = game || 'Unspecified'
  const gameBadge = <span className="lobby-game-badge" title={gameLabel}>{gameLabel}</span>
  function moveGlow(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.setProperty('--glow-x', `${event.clientX - rect.left}px`)
    event.currentTarget.style.setProperty('--glow-y', `${event.clientY - rect.top}px`)
  }
  return <article data-reveal-id={id} ref={cardRef} className={`lobby-card${isJoined ? ' lobby-card-joined' : ''}`} onPointerMove={moveGlow}>
    <div className="lobby-card-heading">
      <h2 className="lobby-card-title" title={lobbyName}>{lobbyName}</h2>
      <ChannelLogo game={game} size="lobby" fallback={gameBadge} />
    </div>
    <div className="lobby-card-secondary">
      <p className="lobby-card-host">{userName} · {skillLevel || 'Any skill'}</p>
      <p className="lobby-card-description">{details || 'No description.'}</p>
    </div>
    {reasons.length > 0 ? (
      <ul className="lobby-card-reasons" aria-label="Why this lobby fits">
        {reasons.map((reason) => <li key={reason}>{reason}</li>)}
      </ul>
    ) : null}
    <div className="lobby-card-footer">
      <span className="lobby-card-count"><Users size={15} aria-hidden="true" />{formatLobbyCapacity({ memberCount, participantLimit })}</span>
      <button className="join-button lobby-card-action" type="button" disabled={unavailable && !canPreview} onClick={canPreview ? onOpen : onJoin}>
        {isJoined ? 'Open Lobby' : canPreview ? 'View Lobby' : isJoining ? <><span className="lobby-spinner" aria-hidden="true" />Joining...</> : full ? 'Full' : unavailable ? 'Invite only' : 'Join Lobby'}
      </button>
    </div>
  </article>
}

export default LobbyCard
