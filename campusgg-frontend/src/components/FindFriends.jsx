import FriendRequestBadge from './FriendRequestBadge.jsx'
import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Clock3, Inbox, Search, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import ChatAvatar from './chat/ChatAvatar.jsx'
import ChannelLogo from './ChannelLogo.jsx'
import ForumSelect from './ForumSelect.jsx'
import PlayerIdentityLine from './PlayerIdentityLine.jsx'
import PlayerProfileLayout from './PlayerProfileLayout.jsx'
import ProfilePreview from './ProfilePreview.jsx'
import { revealFriendRows } from '../utils/revealFriendRows.js'

const relationshipLabels = {
  friend: 'Friends',
  incoming: 'Incoming request',
  outgoing: 'Request pending',
  none: 'Not connected',
}

const batchSizes = { search: 6, recent: 3, suggested: 3 }

function PlayerGrid({ section, firstBatches, limit, children }) {
  const list = useRef(null)
  const previousLimit = useRef(limit)

  useLayoutEffect(() => {
    if (!list.current) return
    const start = firstBatches.current.delete(section) ? 0 : previousLimit.current
    previousLimit.current = limit
    if (limit > start) revealFriendRows(Array.from(list.current.children).slice(start))
  }, [firstBatches, section, limit])

  return <ul className="find-player-grid" ref={list}>{children}</ul>
}

function RequestActions({ person, actions }) {
  const locked = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(onAction) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    try {
      await onAction(person)
    } catch (err) {
      setError(err.message || 'Could not update friend request.')
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  return <>
    {actions.map(([label, onAction, className]) =>
      <button key={label} className={className} type="button" disabled={!onAction || busy} aria-busy={busy || undefined} onClick={() => submit(onAction)}>{label}</button>
    )}
    {error && <small role="alert" className="request-error">{error}</small>}
  </>
}

export default function FindFriends({ enterOnOpen = true, viewerId, onRequest, onCancel, onAccept, people, status, onRetry, onBack, incoming = null, outgoing = null, recentPeople = null, recentStatus, onDecline, onViewFriend, onMessage, games = [], selectedGame = '', missingGame = null, onGameChange, playerQuery = '', onPlayerQuery, searchStatus = 'idle', searchPeople = [], onRefresh, connectionsStatus }) {
  const [drawer, setDrawer] = useState(null)
  const [selection, setSelection] = useState(null)
  const inboxRef = useRef(null)
  const sentRef = useRef(null)
  const bodyRef = useRef(null)
  const suggestedSection = useRef(null)
  const firstBatches = useRef(new Set(enterOnOpen ? ['recent', 'suggested'] : []))
  const pendingCount = incoming?.length
  function leaveGrid() {
    setPinned({ suggested: new Set(), recent: new Set() })
  }
  function closeRequests() {
    const trigger = drawer === 'incoming' ? inboxRef : sentRef
    setDrawer(null)
    trigger.current?.focus()
  }
  const gameLabel = missingGame || selectedGame
  const showGameSelect = games.length > 1
  function changeSuggestedGame(game) {
    firstBatches.current.delete('suggested')
    const body = bodyRef.current
    const section = suggestedSection.current
    if (section && body) {
      // Keep only the space needed to maintain the reader's current scroll position.
      const spare = body.scrollHeight - body.clientHeight - body.scrollTop
      section.style.minHeight = body.scrollTop > 0 ? `${Math.max(0, section.offsetHeight - spare)}px` : ''
    }
    setLimits(previous => ({ ...previous, suggested: batchSizes.suggested }))
    setPinned(previous => ({ ...previous, suggested: new Set() }))
    onGameChange?.(game)
  }
  const playerLists = { recent: recentPeople, suggested: people, search: searchPeople, incoming, outgoing }
  const selected = selection && (
    playerLists[selection.source]?.find(person => person.id === selection.id)
    ?? Object.values(playerLists).flatMap(list => list ?? []).find(person => person.id === selection.id)
  )
  const showProfile = !drawer && Boolean(selected)
  const requestTitle = drawer === 'incoming' ? 'Received Requests' : 'Sent Requests'
  const requestList = drawer === 'incoming' ? incoming : outgoing
  const [limits, setLimits] = useState(batchSizes)
  const [pinned, setPinned] = useState({ suggested: new Set(), recent: new Set() })
  const [requests, setRequests] = useState({})
  const pendingRequests = useRef(new Set())

  function eligible(players, section) {
    return (players || []).filter(person => person.id !== viewerId &&
      (person.relationship === 'none' || (person.relationship === 'outgoing' && pinned[section].has(person.id))))
  }
  const suggested = eligible(people, 'suggested')
  const recent = eligible(recentPeople, 'recent')

  async function addFriend(person) {
    if (!onRequest || pendingRequests.current.has(person.id)) return
    pendingRequests.current.add(person.id)
    setRequests(previous => ({ ...previous, [person.id]: { pending: true } }))
    // Pin only recommendations already on screen, before a socket update can arrive.
    const inSuggested = suggested.slice(0, limits.suggested).some(item => item.id === person.id)
    const inRecent = recent.slice(0, limits.recent).some(item => item.id === person.id)
    setPinned(previous => ({
      suggested: inSuggested ? new Set(previous.suggested).add(person.id) : previous.suggested,
      recent: inRecent ? new Set(previous.recent).add(person.id) : previous.recent,
    }))
    try {
      if (!await onRequest(person)) throw new Error('Could not send friend request.')
      setRequests(previous => ({ ...previous, [person.id]: null }))
      return true
    } catch (err) {
      setPinned(previous => {
        const suggested = new Set(previous.suggested), recent = new Set(previous.recent)
        suggested.delete(person.id)
        recent.delete(person.id)
        return { suggested, recent }
      })
      setRequests(previous => ({ ...previous, [person.id]: { error: err.message || 'Could not send friend request.' } }))
      return false
    } finally {
      pendingRequests.current.delete(person.id)
    }
  }
  function actions(person, requestPanel = false) {
    if (person.relationship === 'friend') return <><button type="button" className="friend-message" disabled={!onMessage} onClick={() => onMessage?.(person)}>Message</button><button type="button" disabled={!onViewFriend} onClick={() => onViewFriend?.(person)}>View Profile</button></>
    if (person.relationship === 'incoming') return <RequestActions person={person} actions={[['Accept', onAccept, 'accept-request'], ['Decline', onDecline]]} />
    if (requestPanel && person.relationship === 'outgoing') return <RequestActions person={person} actions={[['Cancel Request', onCancel]]} />
    const sent = person.relationship === 'outgoing'
    const state = requests[person.id]
    return <><button type="button" className="add-friend" disabled={!onRequest || person.relationship !== 'none' || Boolean(state?.pending)}
      aria-busy={state?.pending || undefined} onClick={() => addFriend(person)}>{sent ? 'Request Sent' : 'Add Friend'}</button>
      {state?.error && <small role="alert" className="request-error">{state.error}</small>}</>

  }
  function requestRow(person) { return <li key={person.id} className="find-friends-row">
    <ProfilePreview person={person}><ChatAvatar name={person.name} userId={person.id} profilePictureVersion={person.profilePictureVersion} /></ProfilePreview>
    <button type="button" className="find-friends-person" onClick={() => { setSelection({ id: person.id, source: drawer }); setDrawer(null) }}><span><strong>{person.name}</strong>{person.username && <PlayerIdentityLine person={person} viewerGames={games} />}</span></button>
    <div className="connection-actions">{actions(person, true)}</div>
  </li> }
  function tilt(event) {
    if (event.pointerType === 'touch' || event.target.closest('.profile-preview') || !matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return
    const card = event.currentTarget
    const rect = card.getBoundingClientRect()
    const angle = fraction => Math.max(-8, Math.min(8, (fraction - .5) * 16))
    card.style.transform = `perspective(1000px) rotateX(${-angle((event.clientY - rect.top) / rect.height)}deg) rotateY(${angle((event.clientX - rect.left) / rect.width)}deg) scale(1.02)`
  }
  function playerCard(person, section) {
    return <li key={person.id} className="find-friends-row find-player-card" onPointerMove={tilt} onPointerLeave={event => event.currentTarget.style.removeProperty('transform')}>
      <div className="find-card-header">
        <ProfilePreview person={person} requestFriend={() => addFriend(person)}><ChatAvatar name={person.name} userId={person.id} profilePictureVersion={person.profilePictureVersion} /></ProfilePreview>
        <button type="button" className="find-friends-person" onClick={() => {
          leaveGrid()
          if (person.relationship === 'friend' && onViewFriend) onViewFriend(person)
          else setSelection({ id: person.id, source: section })
        }}>
          <span className="find-card-identity"><strong title={person.name}>{person.name}</strong>{person.username && <PlayerIdentityLine person={person} viewerGames={games} />}</span>
        </button>
      </div>
      <div className="find-card-footer"><div className="connection-actions">{actions(person)}</div></div>
    </li>
  }
  function grid(players, section) {
    return <><PlayerGrid section={section} firstBatches={firstBatches} limit={limits[section]}>{players.slice(0, limits[section]).map(person => playerCard(person, section))}</PlayerGrid>
      {players.length > limits[section] && <button type="button" className={section === 'search' ? 'discovery-link show-more' : 'discovery-link add-more-players'}
        aria-label={section === 'search' ? 'Show more search results' : section === 'recent' ? 'Add more recently played players' : 'Add more suggested players'}
        onClick={() => setLimits(previous => ({ ...previous, [section]: previous[section] + batchSizes[section] }))}>
        {section === 'search' ? 'Show More' : 'Add More'}
      </button>}</>
  }
  const checkingRelationships = connectionsStatus === 'idle' || connectionsStatus === 'loading'
  const relationshipFeedback = checkingRelationships ? <p role="status">Loading friend relationships...</p>
    : connectionsStatus === 'error' ? <p role="alert">Could not load friend relationships. <button type="button" onClick={onRefresh}>Try again</button></p> : null
  const recentLast = recentStatus === 'error' || (recentStatus === 'ready' && !recent.length)
  const recentSection = <section className="find-player-section">
    <div className="find-player-heading find-recent-heading">
      <h3>Recently Played With</h3>
      <span className="find-recent-caption"><span aria-hidden="true">— </span>Players who shared a CampusGG lobby with you.</span>
    </div>
    {recentStatus === 'signin' ? <p>Sign in to see shared lobby history.</p> : recentStatus === 'loading' ? <p role="status">Loading recent players…</p> : relationshipFeedback || (recent.length ? grid(recent, 'recent') : <p>Explore lobbies to meet players who enjoy the same games. <Link className="discovery-link" to="/lobby">Explore Lobbies</Link></p>)}
  </section>
  return <div className="find-friends">
    <header className="find-friends-header" data-directory={!showProfile || undefined} data-requests={drawer || undefined}>
      {showProfile
        ? <button type="button" className="connection-icon-button" aria-label="Back to Find Friends" onClick={() => setSelection(null)}><ArrowLeft size={20} aria-hidden="true" /></button>
        : <button type="button" className="chat-mobile-back" aria-label="Back to friends" onClick={onBack}><ArrowLeft size={20} aria-hidden="true" /></button>}
      <h2 className={!drawer && !showProfile ? 'sr-only' : undefined}>{drawer ? requestTitle : showProfile ? 'Player Profile' : 'Find Friends'}</h2>
      {!drawer && !showProfile && <label className="find-friends-search">
        <Search size={16} aria-hidden="true" />
        <input aria-label="Find friends by name or username" type="search" placeholder={onPlayerQuery ? 'Find friends by name' : 'Sign in to find friends'} value={playerQuery} maxLength={100}
          onChange={event => { setLimits(previous => ({ ...previous, search: batchSizes.search })); onPlayerQuery?.(event.target.value) }} disabled={!onPlayerQuery} />
      </label>}
      <div className="find-friends-tools">
        <button type="button" className="connection-icon-button" ref={inboxRef} aria-label={pendingCount == null ? 'Received Requests' : `Received Requests, ${pendingCount} pending`} aria-expanded={drawer === 'incoming'} onClick={() => { leaveGrid(); setDrawer(drawer === 'incoming' ? null : 'incoming') }}>
          <Inbox size={19} aria-hidden="true" /><FriendRequestBadge count={pendingCount} />
        </button>
        <button type="button" className="connection-icon-button" ref={sentRef} aria-label="Sent Requests" aria-expanded={drawer === 'outgoing'} onClick={() => { leaveGrid(); setDrawer(drawer === 'outgoing' ? null : 'outgoing') }}>
          <Clock3 size={19} aria-hidden="true" />
        </button>
        {drawer && <button type="button" className="connection-icon-button" aria-label={drawer === 'incoming' ? 'Close received requests' : 'Close sent requests'} onClick={closeRequests}><X size={18} aria-hidden="true" /></button>}
      </div>
    </header>
    <div className="find-friends-body" ref={bodyRef}>
      {drawer ? <section aria-label={requestTitle}>
        {requestList === null ? <p>{connectionsStatus === 'error' ? 'Could not load friend requests.' : connectionsStatus === 'idle' || connectionsStatus === 'loading' ? 'Loading friend requests…' : 'Friend requests are not available yet.'}</p>
          : requestList.length ? <ul>{requestList.map(requestRow)}</ul> : <p>No pending requests.</p>}
      </section> : selected ? (
        <PlayerProfileLayout
          person={selected}
          online={selected.relationship === 'friend' ? selected.online : undefined}
          relationship={relationshipLabels[selected.relationship]}
          contact={actions(selected)}
        >
          {selected.sharedLobby && (
            <section>
              <h3>Shared lobby history</h3>
              <p>{selected.sharedLobby}{selected.sharedGame ? ` · ${selected.sharedGame}` : ''}</p>
              <p>{selected.sharedSessions} shared {selected.sharedSessions === 1 ? 'lobby' : 'lobbies'}</p>
              <p>Last shared: {new Date(selected.lastSharedAt).toLocaleDateString()}</p>
              {selected.relationship === 'friend' && typeof selected.online === 'boolean' && <p>{selected.online ? 'Online' : 'Offline'}</p>}
            </section>
          )}
          {selected.reasons?.length > 0 && (
            <section>
              <h3>Why you match</h3>
              <ul className="player-match-reasons">{selected.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
            </section>
          )}
        </PlayerProfileLayout>
      ) : <>
        {!onPlayerQuery || playerQuery.trim().length < 2 ? null : <section className="find-player-section"><h3>Search Results</h3>{searchStatus === 'loading' || searchStatus === 'idle' ? <p role="status">Searching players…</p> : searchStatus === 'error' ? <p role="alert">Could not search players. <button type="button" onClick={onRefresh}>Try again</button></p> : searchPeople.length ? grid(searchPeople, 'search') : <p>No matching players.</p>}</section>}
        {!recentLast && recentSection}
        <section className="find-player-section find-suggested-section" ref={suggestedSection}>
          <div className="find-player-heading">
            <h3>Suggested Players</h3>
            {showGameSelect
              ? <ForumSelect className="find-player-game" label="Suggested players game" value={selectedGame} align="end"
                options={games.map(game => ({ value: game, label: game, icon: <ChannelLogo game={game} small /> }))}
                onValueChange={changeSuggestedGame} />
              : selectedGame ? <span className="find-player-game-label">{selectedGame}</span> : null}
          </div>
          {status === 'signin' ? <p>Sign in to see suggested teammates.</p> : status === 'loading' || status === 'idle' ? <p role="status">Looking for compatible players…</p> : status === 'error' ? <p role="alert">Could not load suggested teammates. <button type="button" onClick={onRetry}>Try again</button></p> : status === 'profile' ? <p>Add {gameLabel || 'a game'} to your profile to see suggestions. <Link className="discovery-link" to="/profile">Update Profile</Link></p> : relationshipFeedback || (suggested.length ? grid(suggested, 'suggested') : <p>{gameLabel ? `No compatible ${gameLabel} players yet.` : 'No suggested players found.'} Check back after more students join.</p>)}
        </section>
        {recentLast && recentSection}
      </>}
    </div>
  </div>
}
