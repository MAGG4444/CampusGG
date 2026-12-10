import DelayedPlaceholder from './DelayedPlaceholder.js'
import { useBatchReveal } from '../hooks/useBatchReveal.js'
import { useStickyBackground } from '../hooks/useStickyBackground.js'
import { apiFetch } from '../api/request.js'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Gamepad2, Zap } from 'lucide-react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useJoinedLobbies } from '../context/useJoinedLobbies.js'
import LobbyFilters, { ActiveLobbyFilters, LobbyFilterDialog } from './LobbyFilters.jsx'
import LobbyCard from './LobbyCard.jsx'
import RecommendedLobbies from './RecommendedLobbies.jsx'
import SearchBar from './SearchBar.jsx'
import { useAuth } from '../context/useAuth.js'
import { filterLobbyFeed, startLobbyFeedSync } from '../utils/lobbyFeedSync.js'
import { attemptLobbyJoin, currentLobbyFromFeed } from '../utils/currentLobby.js'
import { quickJoin } from '../api/recommendations.js'
import CurrentLobbyDialog from './CurrentLobbyDialog.jsx'

const LOBBY_BATCH_SIZE = 6
const mobileFiltersQuery = '(max-width: 680px)'
const filterDefaults = { game: 'All Games', role: '', skill: 'Any Skill', capacity: 'any', visibility: 'all' }

function LobbyFeed({ restore, onRemember }) {
  const navigate = useNavigate()
  const { joinedLobbyIds, isLobbyJoined, getLobbyRole, joinLobby, refreshMemberships } = useJoinedLobbies()

  // Real lobby data from PostgreSQL
  const [lobbies, setLobbies] = useState(restore?.lobbies ?? [])
  const [isLoading, setIsLoading] = useState(!restore)
  const [hasFeedData, setHasFeedData] = useState(Boolean(restore))
  const [error, setError] = useState(null)

  // Existing frontend UI state
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const selectedGame = params.get('game') || filterDefaults.game
  const selectedRole = params.get('role') || filterDefaults.role
  const selectedSkill = params.get('skill') || filterDefaults.skill
  const capacity = params.get('capacity') || filterDefaults.capacity
  const visibility = params.get('visibility') || filterDefaults.visibility
  const searchValue = params.get('q') || ''
  const [filtersOpen, setFiltersOpen] = useState(restore?.filtersOpen ?? true)
  const [isMobile, setIsMobile] = useState(() => Boolean(window.matchMedia?.(mobileFiltersQuery).matches))
  const [draftFilters, setDraftFilters] = useState(null)
  const filterValues = { game: selectedGame, role: selectedRole, skill: selectedSkill, capacity, visibility }
  useEffect(() => {
    const media = window.matchMedia?.(mobileFiltersQuery)
    if (!media) return
    function switchLayout({ matches }) {
      setIsMobile(matches)
      setDraftFilters(null)
    }
    media.addEventListener('change', switchLayout)
    return () => media.removeEventListener('change', switchLayout)
  }, [])
  const [visibleCount, setVisibleCount] = useState(restore?.visibleCount ?? LOBBY_BATCH_SIZE)
  const [loadingMore, setLoadingMore] = useState(false)
  const pageRef = useRef(null)
  const toolbarRef = useRef(null)
  useStickyBackground(toolbarRef)
  const resultsRef = useRef(null)
  const sentinelRef = useRef(null)
  const loadingMoreRef = useRef(false)
  const revealTimerRef = useRef(null)

  const { user, isAuthenticated, token } = useAuth()
  const accessibleLobbies = useMemo(() => lobbies.filter(lobby =>
    lobby.visibility === 'public' || (isAuthenticated && (lobby.visibility === 'friends' || isLobbyJoined(lobby.id)))
  ), [lobbies, isAuthenticated, isLobbyJoined])
  const viewerGames = useMemo(
    () => [...new Set(
      (user?.gamingProfiles ?? [])
        .map((profile) => profile.game)
        .filter(Boolean),
    )],
    [user?.gamingProfiles],
  )
  const [joinError, setJoinError] = useState('')
  const [joiningLobbyId, setJoiningLobbyId] = useState(null)
  const [isFindingSquad, setIsFindingSquad] = useState(false)
  const joinRequestRef = useRef(null)
  const syncRef = useRef(null)
  useEffect(() => () => joinRequestRef.current?.abort(), [])
  const [conflictLobby, setConflictLobby] = useState(null)
  const [joinedCard, setJoinedCard] = useState(null)
  const [cardVisibility, setCardVisibility] = useState(null)
  const currentLobby = currentLobbyFromFeed(joinedLobbyIds, getLobbyRole, lobbies)
  const currentId = currentLobby ? String(currentLobby.id) : null

  // ============================================================
  // FETCH LOBBIES FROM POSTGRESQL
  // ============================================================

  useEffect(() => {
    async function fetchLobbies(signal) {
      try {
        const [feedResult, membershipResult] = await Promise.allSettled([
          apiFetch('/lobbies/db', { signal, token }),
          token ? refreshMemberships(signal) : Promise.resolve(),
        ])
        if (feedResult.status === 'rejected') throw feedResult.reason
        const response = feedResult.value

        if (!response.ok) {
          throw new Error('Unable to load lobbies')
        }

        const data = await response.json()

        if (!Array.isArray(data)) {
          throw new Error('Invalid lobby data received')
        }

        // Adapt backend records to the existing LobbyCard props.
        const seen = new Set()
        const formattedLobbies = data.filter(lobby => {
          if (seen.has(lobby.id)) return false
          seen.add(lobby.id)
          return true
        }).map((lobby) => ({ ...lobby, userName: lobby.host?.username ?? 'Unknown host' }))

        if (signal.aborted) return
        setLobbies((current) => JSON.stringify(current) === JSON.stringify(formattedLobbies) ? current : formattedLobbies)
        setHasFeedData(true)
        setError(membershipResult.status === 'rejected' ? 'Unable to refresh lobby membership.' : null)
      } catch {
        if (signal.aborted) {
          return
        }

        setError('Unable to load lobbies from the server.')
      } finally {
        if (!signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    const stop = startLobbyFeedSync({ load: fetchLobbies, onError: () => {}, document, window })
    syncRef.current = stop
    return () => { syncRef.current = null; stop() }
  }, [token, refreshMemberships])

  // ============================================================
  // FILTER LOBBIES
  // ============================================================

  const filteredLobbies = useMemo(() => {
    const matches = filterLobbyFeed(
      accessibleLobbies,
      searchValue, selectedGame, selectedSkill, capacity, visibility, selectedRole,
    )
    const unrestricted = !searchValue.trim() && selectedGame === 'All Games' && selectedSkill === 'Any Skill' && !selectedRole && capacity === 'any' && visibility === 'all'
    if (!unrestricted || !currentId) return matches
    const index = matches.findIndex(lobby => String(lobby.id) === currentId)
    return index > 0 ? [matches[index], ...matches.slice(0, index), ...matches.slice(index + 1)] : matches
  }, [accessibleLobbies, searchValue, selectedGame, selectedSkill, capacity, visibility, selectedRole, currentId])

  const revealList = useBatchReveal()
  const visibleLobbies = filteredLobbies.slice(0, visibleCount)
  const hasMore = visibleCount < filteredLobbies.length
  const filterKey = JSON.stringify([searchValue, selectedGame, selectedSkill, capacity, visibility, selectedRole])
  const joinedRendered = Boolean(currentId && visibleLobbies.some(lobby => String(lobby.id) === currentId))

  useLayoutEffect(() => {
    const toolbar = toolbarRef.current
    const page = pageRef.current
    if (!toolbar || !page) return undefined
    const update = () => page.style.setProperty('--lobby-toolbar-height', `${toolbar.getBoundingClientRect().height}px`)
    update()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(toolbar)
    window.addEventListener('resize', update)
    return () => { observer?.disconnect(); window.removeEventListener('resize', update) }
  }, [])

  useEffect(() => {
    if (!joinedCard || !currentId || !joinedRendered || typeof IntersectionObserver === 'undefined') return undefined
    let observer
    let active = true
    const observe = () => {
      observer?.disconnect()
      const top = Math.max(0, Math.ceil(toolbarRef.current?.getBoundingClientRect().bottom ?? 0))
      observer = new IntersectionObserver(entries => {
        if (!active) return
        const entry = entries.find(item => item.target === joinedCard)
        if (entry) setCardVisibility({ id: currentId, card: joinedCard, filterKey, visible: entry.isIntersecting && entry.intersectionRatio >= 0.98 })
      }, { root: null, rootMargin: `-${top}px 0px 0px 0px`, threshold: [0, 0.98, 1] })
      observer.observe(joinedCard)
    }
    observe()
    window.addEventListener('resize', observe)
    return () => { active = false; observer?.disconnect(); window.removeEventListener('resize', observe) }
  }, [joinedCard, currentId, joinedRendered, filterKey])

  const showMyLobby = Boolean(currentId && (!joinedRendered || typeof IntersectionObserver === 'undefined' || (cardVisibility?.id === currentId && cardVisibility.card === joinedCard && cardVisibility.filterKey === filterKey && !cardVisibility.visible)))

  useEffect(() => {
    if (!hasMore || !sentinelRef.current || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting) || loadingMoreRef.current) return
      loadingMoreRef.current = true
      setLoadingMore(true)
      revealTimerRef.current = window.setTimeout(() => {
        revealTimerRef.current = null
        loadingMoreRef.current = false
        setVisibleCount(count => count + LOBBY_BATCH_SIZE)
        setLoadingMore(false)
      }, 120)
    }, { root: null, rootMargin: '300px 0px' })
    observer.observe(sentinelRef.current)
    return () => {
      observer.disconnect()
      if (revealTimerRef.current !== null) window.clearTimeout(revealTimerRef.current)
      revealTimerRef.current = null
      loadingMoreRef.current = false
    }
  }, [hasMore, visibleCount, filterKey])

  function resetResults() {
    if (revealTimerRef.current !== null) window.clearTimeout(revealTimerRef.current)
    revealTimerRef.current = null
    loadingMoreRef.current = false
    setLoadingMore(false)
    setVisibleCount(LOBBY_BATCH_SIZE)
    const results = resultsRef.current
    const toolbar = toolbarRef.current
    if (results && toolbar && results.getBoundingClientRect().top < toolbar.getBoundingClientRect().bottom) {
      results.scrollIntoView({ block: 'start', behavior: 'auto' })
    }
  }

  // ============================================================
  // LOBBY ACTIONS
  // ============================================================

  
  const initialView = useRef(restore)
  useLayoutEffect(() => {
    if (initialView.current) {
      window.scrollTo({ top: initialView.current.scrollY, behavior: 'instant' })
      initialView.current = null
    }
  }, [])

  function openLobby(id) {
    onRemember?.({ scrollY: window.scrollY, lobbies, filtersOpen, visibleCount })
    navigate(`/lobby/${id}`, { state: { fromLobbyFeed: true } })
  }

  function signInFromFeed() {
    const { pathname, search, hash } = location
    navigate('/signin', { state: { from: { pathname, search, hash } } })
  }

  async function handleJoin(lobby, returnFocus, confirmation) {
    if (!isAuthenticated) {
      signInFromFeed()
      return
    }

    if (isLobbyJoined(lobby.id)) {
      openLobby(lobby.id)
      return
    }

    if (joiningLobbyId || joinRequestRef.current) {
      return
    }

    setJoiningLobbyId(lobby.id)
    setJoinError('')
    const controller = new AbortController()
    joinRequestRef.current = controller

    try {
      const conflict = await attemptLobbyJoin({ lobby, joinLobby, signal: controller.signal, confirmation })
      if (controller.signal.aborted) return
      if (conflict) {
        setConflictLobby({ target: lobby, confirmation: conflict, returnFocus })
        if (confirmation) setJoinError('Your current lobby changed. Review the updated details before switching.')
        return
      }
      setConflictLobby(null)
      openLobby(lobby.id)
    } catch (error) {
      if (controller.signal.aborted) return
      if (error.data?.code === 'LOBBY_MEMBERSHIP_CHANGED') setConflictLobby(null)
      if (error?.status === 404 || error?.status === 409) syncRef.current?.refresh()
      setJoinError(
        error?.status === 404 ? 'This lobby is no longer available.' : error instanceof Error
          ? error.message
          : 'Unable to join lobby.',
      )
    } finally {
      if (joinRequestRef.current === controller) joinRequestRef.current = null
      if (!controller.signal.aborted) setJoiningLobbyId(null)
    }
  }


  async function handleFindSquad() {
    if (!isAuthenticated) {
      signInFromFeed()
      return
    }
    if (currentId) {
      openLobby(currentId)
      return
    }
    if (joinRequestRef.current) return

    const controller = new AbortController()
    joinRequestRef.current = controller
    setIsFindingSquad(true)
    setJoinError('')
    try {
      const data = await quickJoin(token, {
        game: selectedGame === 'All Games' ? undefined : selectedGame,
        signal: controller.signal,
      })
      if (controller.signal.aborted) return
      if (data?.lobbyId) {
        await refreshMemberships(controller.signal)
        if (controller.signal.aborted) return
        openLobby(data.lobbyId)
        return
      }
      if (data?.fallback === 'create-lobby') {
        const params = new URLSearchParams()
        if (data.prefill?.game) params.set('game', data.prefill.game)
        if (data.prefill?.neededRoles?.length) {
          params.set('roles', data.prefill.neededRoles.join(','))
        }
        const query = params.toString()
        navigate(`/create-lobby${query ? `?${query}` : ''}`)
      }
    } catch (error) {
      if (!controller.signal.aborted) setJoinError(error instanceof Error ? error.message : 'Unable to find a squad.')
    } finally {
      if (joinRequestRef.current === controller) joinRequestRef.current = null
      if (!controller.signal.aborted) setIsFindingSquad(false)
    }
  }

  function updateFilters(changes) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (!value || value === filterDefaults[key]) next.delete(key)
      else next.set(key, value)
    }
    setParams(next, { replace: true, preventScrollReset: true, state: location.state })
    resetResults()
  }

  function handleFilterChange(key, value) {
    const changes = { [key]: value }
    if (key === 'game' && value !== (draftFilters?.game ?? selectedGame)) changes.role = ''
    if (draftFilters) setDraftFilters({ ...draftFilters, ...changes })
    else updateFilters(changes)
  }

  function clearFilters() {
    updateFilters(filterDefaults)
  }

  function handleSearchChange(value) {
    updateFilters({ q: value })
  }
  const filterGames = accessibleLobbies.map(lobby => lobby.game)
  const guestFriendsFilter = visibility === 'friends' && !isAuthenticated
  const hasConstraints = Boolean(searchValue.trim()) || selectedGame !== 'All Games' || selectedSkill !== 'Any Skill' || Boolean(selectedRole) || capacity !== 'any' || visibility !== 'all'
  const recommendationsHidden = Boolean(searchValue.trim()) || selectedSkill !== 'Any Skill' || Boolean(selectedRole) || capacity !== 'any' || visibility !== 'all' || Boolean(currentId)
  function clearAllConstraints() {
    updateFilters({ ...filterDefaults, q: '' })
  }

  // ============================================================
  // RENDER EXISTING CAMPUSGG UI
  // ============================================================

  return (
    <section className="lobby-page" ref={pageRef}>
      <div className="lobby-toolbar" ref={toolbarRef} aria-label="Lobby browsing controls">
        <SearchBar value={searchValue} onChange={handleSearchChange} />
        <button type="button" className="lobby-filters-toggle" aria-controls={isMobile ? (draftFilters ? 'lobby-filter-dialog' : undefined) : 'lobby-filters'}
          aria-haspopup={isMobile ? 'dialog' : undefined} aria-expanded={isMobile ? Boolean(draftFilters) : filtersOpen}
          onClick={() => isMobile ? setDraftFilters(filterValues) : setFiltersOpen(open => !open)}>
          Filters
        </button>
        <button
          className="find-squad-button"
          type="button"
          onClick={handleFindSquad}
          disabled={isFindingSquad || Boolean(joiningLobbyId)}
        >
          {isFindingSquad
            ? <><span className="lobby-spinner" aria-hidden="true" />Finding a squad…</>
            : <><Zap size={16} aria-hidden="true" />Find a squad</>}
        </button>
        <button
          className="create-lobby-button"
          type="button"
          onClick={() => navigate('/create-lobby')}
        >
          + Create
        </button>
      </div>
      {isMobile && draftFilters && <LobbyFilterDialog {...draftFilters} availableGames={filterGames}
        onChange={handleFilterChange} onCancel={() => setDraftFilters(null)}
        onApply={() => { setDraftFilters(null); updateFilters(draftFilters) }} />}
      <div className={`lobby-feed-layout ${!isMobile && filtersOpen ? 'filters-open' : ''}`}>
      <div className="lobby-filters-column">
        {!isMobile && <LobbyFilters open={filtersOpen} {...filterValues} availableGames={filterGames} onChange={handleFilterChange} />}
      </div>
      <div className="lobby-feed-content">
      <div ref={resultsRef} className="lobby-results-anchor" />
      <ActiveLobbyFilters {...filterValues} onChange={handleFilterChange} onClear={clearFilters} />

      <RecommendedLobbies
        token={token}
        isAuthenticated={isAuthenticated}
        game={selectedGame}
        viewerGames={viewerGames}
        onGameChange={(value) => handleFilterChange('game', value)}
        hidden={recommendationsHidden}
        refreshKey={joinedLobbyIds.join('|')}
        onJoin={handleJoin}
        joiningLobbyId={joiningLobbyId}
        isLobbyJoined={isLobbyJoined}
      />
      
      {joinError && !conflictLobby ? (
        <div className="lobby-join-error" role="alert">
          {joinError}
        </div>
      ) : null}

      {error && hasFeedData ? <div className="lobby-sync-error" role="status">{error} <button type="button" onClick={() => syncRef.current?.refresh()}>Retry</button></div> : null}
      {isLoading ? (
        <DelayedPlaceholder>
          <div className="lobby-grid lobby-skeleton-grid" role="status" aria-label="Loading lobbies">
            {[0, 1, 2, 3].map(index => <div className="lobby-skeleton" aria-hidden="true" key={index}><span /><span /><span /></div>)}
          </div>
        </DelayedPlaceholder>
      ) : error && !hasFeedData ? (
        <div className="lobby-empty-state" role="alert">
          <h2>Unable to load lobbies</h2><p>Please check your connection and try again.</p>
          <button type="button" className="lobby-empty-secondary" onClick={() => syncRef.current?.refresh()}>Retry</button>
        </div>
      ) : visibleLobbies.length === 0 ? (
        <div className="lobby-empty-state">
          <h2>{hasConstraints ? 'No matching lobbies' : 'No lobbies yet'}</h2>
          <p>{guestFriendsFilter ? 'Sign in to see lobbies shared with friends.' : hasConstraints ? 'Try adjusting your search or filters.' : 'Be the first to create one.'}</p>
          <div className="lobby-empty-actions">
            {hasConstraints && <button type="button" className="lobby-empty-secondary" onClick={clearAllConstraints}>Clear Filters</button>}
            {guestFriendsFilter && <button type="button" className="lobby-empty-secondary" onClick={signInFromFeed}>Sign In</button>}
            {!hasConstraints && <button type="button" className="lobby-empty-secondary" onClick={handleFindSquad}>Find a squad</button>}
            <button type="button" className="create-lobby-button" onClick={() => navigate('/create-lobby')}>+ Create</button>
          </div>
        </div>
      ) : (
        <section className="lobby-grid" ref={revealList}>
          {visibleLobbies.map((lobby) => (
            <LobbyCard
              key={lobby.id}
              id={lobby.id}
              lobbyName={lobby.lobbyName}
              userName={lobby.userName}
              details={lobby.details}
              game={lobby.game}
              skillLevel={lobby.skillLevel}
              memberCount={lobby.memberCount}
              participantLimit={lobby.participantLimit}
              visibility={lobby.visibility}
              isJoined={isLobbyJoined(lobby.id)}
              cardRef={String(lobby.id) === currentId ? setJoinedCard : undefined}
              isJoining={String(joiningLobbyId) === String(lobby.id)}
              onOpen={() => openLobby(lobby.id)}
              onJoin={event => handleJoin(lobby, event?.currentTarget)}
            />
          ))}
        </section>
      )}

      {!isLoading && !(!hasFeedData && error) && filteredLobbies.length > 0 && (hasMore
        ? <div ref={sentinelRef} className="lobby-list-status" role="status">{loadingMore ? <><span className="lobby-spinner" aria-hidden="true" />Loading more lobbies…</> : 'More lobbies below'}
            {typeof IntersectionObserver === 'undefined' && <button type="button" onClick={() => setVisibleCount(count => count + LOBBY_BATCH_SIZE)}>Load more</button>}
          </div>
        : <p className="lobby-list-status">You’ve reached the end.</p>)}
      </div>
      </div>
      {currentId && <button type="button" className={`my-lobby-shortcut${showMyLobby ? ' is-visible' : ''}`} aria-label="Open My Lobby" aria-hidden={!showMyLobby} inert={!showMyLobby} tabIndex={showMyLobby ? 0 : -1} onClick={() => openLobby(currentId)}>
        <Gamepad2 size={17} aria-hidden="true" /> My Lobby <ArrowUpRight size={15} aria-hidden="true" />
      </button>}
      {conflictLobby && <CurrentLobbyDialog confirmation={conflictLobby.confirmation} returnFocus={conflictLobby.returnFocus} busy={Boolean(joiningLobbyId)} error={joinError}
        onCancel={() => { setJoinError(''); setConflictLobby(null) }}
        onSwitch={() => handleJoin(conflictLobby.target, conflictLobby.returnFocus, conflictLobby.confirmation)}
        onView={(id) => { setConflictLobby(null); openLobby(id) }} />}
    </section>
  )
}

export default LobbyFeed
