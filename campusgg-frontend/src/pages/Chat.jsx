import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Search, UserRoundPlus, UsersRound } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { getSuggestedUsers } from '../api/recommendations.js'
import { useAuth } from '../context/useAuth.js'
import { onPageReturn } from '../utils/onPageReturn.js'
import { useConnectionSearch } from '../utils/useConnections.js'
import { useRecentPlayers } from '../utils/useRecentPlayers.js'
import ChatAvatar from '../components/chat/ChatAvatar.jsx'
import { useChat } from '../context/chatContext.js'
import FindFriends from '../components/FindFriends.jsx'
import FriendRequestBadge from '../components/FriendRequestBadge.jsx'
import FriendProfile from '../components/FriendProfile.jsx'
import PlayerIdentityLine from '../components/PlayerIdentityLine.jsx'
import { friendsPress } from '../utils/friendsPress.js'
import FriendsIndex from '../components/FriendsIndex.jsx'
import './Chat.css'


function FindFriendsButton({ count, onClick, inProfile = false }) {
  return (
    <button type="button" className={inProfile ? 'connection-icon-button friend-profile-discovery' : 'connection-icon-button'}
      aria-label={count ? `Find Friends, ${count} pending friend ${count === 1 ? 'request' : 'requests'}` : 'Find Friends'}
      onClick={onClick}>
      <UserRoundPlus size={20} aria-hidden="true" />
      <FriendRequestBadge count={count} />
    </button>
  )
}

function RealConnection({ locationKey }) {
  const { isAuthenticated, token, user } = useAuth()
  const { openConversation, presence, connections } = useChat()
  const [view, setView] = useState('discover')
  const [discoveryVisit, setDiscoveryVisit] = useState(0)
  const [friendQuery, setFriendQuery] = useState('')
  const [playerQuery, setPlayerQuery] = useState('')
  const [selectedFriendId, setSelectedFriendId] = useState(null)
  const previousLocation = useRef(locationKey)
  const listTrigger = useRef(null)
  const listSearch = useRef(null)
  const search = useConnectionSearch(isAuthenticated ? token : null, view === 'discover' ? playerQuery : '')
  const ready = connections.status === 'ready'
  const recent = useRecentPlayers(isAuthenticated ? token : null, view === 'discover')
  const filteredFriends = connections.friends.filter(person => `${person.name} ${person.username}`.toLowerCase().includes(friendQuery.trim().toLowerCase()))
  const relationships = new Map([...connections.friends, ...connections.incoming, ...connections.outgoing].map(person => [person.id, person.relationship]))
  const recentPeople = recent.items.map(person => {
    const relationship = ready ? relationships.get(person.id) || 'none' : undefined
    return { ...person, relationship, online: relationship === 'friend' ? presence?.get(person.id) : undefined }
  })
  const [suggestionsByGame, setSuggestionsByGame] = useState(() => new Map())
  const [selectedGame, setSelectedGame] = useState('')
  const viewerGames = useMemo(() => [...new Set((user?.gamingProfiles ?? []).map(profile => profile.game).filter(Boolean))], [user?.gamingProfiles])
  const activeGame = viewerGames.includes(selectedGame) ? selectedGame : viewerGames[0] ?? ''
  const recommendations = suggestionsByGame.get(activeGame) ?? { status: 'loading', items: [] }
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (view !== 'discover' || !isAuthenticated || !token) return undefined
    const controller = new AbortController()
    function store(result) {
      if (!controller.signal.aborted) setSuggestionsByGame(current => new Map(current).set(activeGame, result))
    }
    getSuggestedUsers(token, { game: activeGame || undefined, limit: 20, signal: controller.signal })
      .then(data => {
        if (!Array.isArray(data?.items) || data.items.some(item => !item?.user?.id || !item.user.username)) throw new Error('Invalid suggestions response')
        store({ status: data.needsProfile ? 'profile' : 'ready', items: data.items, game: data.game ?? activeGame })
      })
      .catch(() => store({ status: 'error', items: [] }))
    return () => controller.abort()
  }, [view, token, isAuthenticated, activeGame, retry])
  useEffect(() => {
    if (view === 'discover' && recommendations.status === 'error') {
      return onPageReturn(() => setRetry(value => value + 1))
    }
  }, [view, recommendations.status])

  function retrySuggestions() {
    setSuggestionsByGame(current => {
      const next = new Map(current)
      next.delete(activeGame)
      return next
    })
    setRetry(value => value + 1)
  }
  const openDiscovery = useCallback(() => {
    setDiscoveryVisit(value => value + 1)
    setPlayerQuery('')
    setView('discover')
  }, [])
  useLayoutEffect(() => {
    if (previousLocation.current !== locationKey) {
      previousLocation.current = locationKey
      openDiscovery()
    }
  }, [locationKey, openDiscovery])
  useLayoutEffect(() => {
    if (view === 'list') {
      const target = listTrigger.current
      const origin = target?.isConnected ? target : listSearch.current
      origin?.focus({ preventScroll: true })
    }
  }, [view])
  const people = recommendations.items.map(({ user: person, reasons }) => ({ ...person, name: person.displayName || person.username, reasons, relationship: ready ? relationships.get(person.id) || 'none' : undefined }))
  const selectedFriend = connections.friends.find(person => person.id === selectedFriendId)
  const showProfile = view === 'friend' && Boolean(selectedFriend)
  const detailOpen = view === 'discover' || showProfile
  const pendingCount = view === 'discover' ? 0 : connections.incoming.length

  return <div className="chat-page page-enter" {...friendsPress}><section className="chat-workspace connection-workspace" aria-label="Friends workspace">
    <aside className={`chat-sidebar ${detailOpen ? 'chat-sidebar-mobile-hidden' : ''}`}>
      <div className="friends-search-row"><div className="friends-search"><Search size={18} aria-hidden="true" /><input ref={listSearch} type="search" aria-label="Search Friends" placeholder="Search Friends" value={friendQuery} onChange={event => setFriendQuery(event.target.value)} disabled={!ready && !connections.friends.length} /></div><FindFriendsButton count={pendingCount} onClick={event => { listTrigger.current = event?.currentTarget; openDiscovery() }} /></div>
      <div className="connection-list-content connection-friends-content">{connections.status === 'error' && <p role="alert">Could not load friends.</p>}<FriendsIndex people={filteredFriends} emptyMessage={!isAuthenticated ? 'Sign in to see friends.' : connections.status === 'error' ? 'Friends could not be loaded.' : !ready ? 'Loading friends…' : friendQuery ? 'No matching friends.' : 'No friends yet.'} renderFriend={person => <li key={person.id} className="find-friends-row"><button type="button" className="find-friends-person" aria-current={showProfile && person.id === selectedFriendId ? true : undefined} onClick={event => { listTrigger.current = event?.currentTarget; setSelectedFriendId(person.id); setView('friend') }}><ChatAvatar name={person.name} userId={person.id} profilePictureVersion={person.profilePictureVersion} online={presence?.get(person.id)} /><span><strong>{person.name}</strong><PlayerIdentityLine person={person} viewerGames={viewerGames} /></span></button></li>} /></div>
    </aside>
    <section className={`active-chat-panel connection-detail ${detailOpen ? '' : 'active-chat-panel-mobile-hidden'}`} aria-label="Friends details">
      {showProfile ? <FriendProfile key={selectedFriendId} id={selectedFriendId} listPerson={selectedFriend} onClose={() => setView('list')}
        findFriendsAction={<FindFriendsButton count={pendingCount} onClick={openDiscovery} inProfile />} /> : view === 'discover' ? <FindFriends key={discoveryVisit} enterOnOpen={discoveryVisit === 0} viewerId={user?.id} onRequest={ready ? connections.requestFriend : undefined} people={people} recentPeople={recentPeople} recentStatus={recent.status} incoming={ready ? connections.incoming : null} outgoing={ready ? connections.outgoing : null} onAccept={connections.acceptRequest} onCancel={connections.cancelRequest} onDecline={connections.declineRequest} onViewFriend={person => { setSelectedFriendId(person.id); setView('friend') }} onMessage={openConversation} playerQuery={playerQuery} onPlayerQuery={isAuthenticated && token ? setPlayerQuery : undefined} searchStatus={search.status} searchPeople={search.items.map(person => ({ ...person, relationship: ready ? relationships.get(person.id) || 'none' : undefined }))} onRefresh={() => { connections.refresh(); search.refresh() }} connectionsStatus={connections.status} status={!isAuthenticated || !token ? 'signin' : recommendations.status} games={viewerGames} selectedGame={activeGame} missingGame={recommendations.game ?? null} onGameChange={setSelectedGame} onRetry={retrySuggestions} onBack={() => setView('list')} /> : <div className="chat-empty-state"><span className="chat-empty-icon"><UsersRound size={32} aria-hidden="true" /></span><h2>Your friends</h2><p>Select a friend to view their profile.</p></div>}
    </section>
  </section></div>
}
export default function Chat() {
  const { token, isAuthenticated } = useAuth()
  const location = useLocation()
  return <RealConnection key={isAuthenticated ? token : 'anonymous'} locationKey={location.key} />
}
