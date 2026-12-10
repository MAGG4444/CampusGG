import { useEffect, useId, useRef, useState } from 'react'
import { ChevronRight, Clock3, History, Radio, Trophy, X } from 'lucide-react'
import { getSteamAchievements, getSteamActivity } from '../api/steam.js'
import { formatPlaytime } from '../utils/steam.js'
import SteamGameIcon from './SteamGameIcon.jsx'
import './SteamActivity.css'

const ACTIVITY_INTERVAL = 60_000
const unlockDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

function GameAchievements({ token, userId, appId }) {
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getSteamAchievements(token, appId, { userId, signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) setResult(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ status: 'UNAVAILABLE' })
      })
    return () => controller.abort()
  }, [token, userId, appId, attempt])

  if (!result) return <p className="steam-activity-note" role="status">Loading achievements…</p>
  if (result.status === 'UNSUPPORTED' || (result.status === 'OK' && result.total === 0)) {
    return <p className="steam-activity-note" role="status">This game has no Steam achievements.</p>
  }
  if (result.status !== 'OK') {
    return (
      <div className="steam-achievement-error">
        <p className="steam-activity-note" role="status">Achievements are unavailable for this game.</p>
        <button type="button" onClick={() => { setResult(null); setAttempt(value => value + 1) }}>Try again</button>
      </div>
    )
  }

  return (
    <div className="steam-achievement-result">
      <div className="steam-achievement-progress">
        <progress aria-label="Achievement completion" value={result.unlocked} max={result.total} />
        <strong aria-label={`${result.unlocked} of ${result.total} unlocked`}>{result.unlocked} / {result.total}</strong>
      </div>
      {result.recent.length > 0 && (
        <ul aria-label="Unlocked achievements">
          {result.recent.map(({ name, unlockedAt }, index) => (
            <li key={`${name}-${index}`}>
              <span>{name}</span>
              {unlockedAt && <time dateTime={unlockedAt}>{unlockDate.format(new Date(unlockedAt))}</time>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function SteamActivity({ token, userId, stats, refreshVersion = 0 }) {
  const [activity, setActivity] = useState(null)
  const [selectedGameId, setSelectedGameId] = useState(null)
  const [view, setView] = useState('recent')
  const detailRef = useRef(null)
  const triggerRef = useRef(null)
  const panelId = useId()

  useEffect(() => {
    let controller
    let timer
    const page = globalThis.document

    function pollWhileVisible() {
      clearTimeout(timer)
      controller?.abort()
      if (page?.hidden) return

      controller = new AbortController()
      const { signal } = controller
      getSteamActivity(token, { userId, signal })
        .then(data => {
          if (!signal.aborted) setActivity(data)
        })
        .catch(() => {
          if (!signal.aborted) setActivity({ presenceStatus: 'UNAVAILABLE', recentGames: null })
        })
        .finally(() => {
          if (!signal.aborted) timer = setTimeout(pollWhileVisible, ACTIVITY_INTERVAL)
        })
    }

    pollWhileVisible()
    page?.addEventListener('visibilitychange', pollWhileVisible)
    return () => {
      clearTimeout(timer)
      controller?.abort()
      page?.removeEventListener('visibilitychange', pollWhileVisible)
    }
  }, [token, userId, refreshVersion])

  useEffect(() => {
    if (selectedGameId && detailRef.current) {
      detailRef.current.focus({ preventScroll: true })
      detailRef.current.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
  }, [selectedGameId])

  if (activity?.status === 'NOT_LINKED') return null

  const library = new Map()
  for (const game of [...(stats.topGames ?? []), stats.cs2, stats.dota2]) {
    if (game && !library.has(game.appId)) library.set(game.appId, game)
  }
  const mostPlayed = [...library.values()].sort((a, b) => b.playtimeForeverMinutes - a.playtimeForeverMinutes)
  const recentGames = activity?.recentGames
  const playing = activity?.currentGame
  const recentPlaying = recentGames?.find(game => game.appId === playing?.appId)
  const current = playing && (recentPlaying ?? library.get(playing.appId) ?? playing)
  const otherRecent = recentGames?.filter(game => game.appId !== playing?.appId)
  const useRecent = view === 'recent' || !mostPlayed.length
  const tiles = useRecent ? otherRecent : mostPlayed
  const selected = selectedGameId && (library.get(selectedGameId)
    ?? recentGames?.find(game => game.appId === selectedGameId)
    ?? (playing?.appId === selectedGameId ? playing : null))
  const selectedRecent = selected && recentGames?.find(game => game.appId === selected.appId)
  const selectedRecentMinutes = selectedRecent?.playtime2WeeksMinutes ?? selected?.playtime2WeeksMinutes

  function openDetails(game, event) {
    triggerRef.current = event.currentTarget
    if (selectedGameId === game.appId) {
      closeDetails()
      return
    }
    setSelectedGameId(game.appId)
  }

  function closeDetails() {
    setSelectedGameId(null)
    triggerRef.current?.focus()
  }

  function changeView(next) {
    if (next === view) return
    setView(next)
    setSelectedGameId(null)
  }

  const playingContent = current && <>
    <SteamGameIcon game={current} variant="cover" className="steam-now-cover" />
    <span className="steam-now-caption">
      <span id={`${panelId}-live`} className="steam-live-label"><i aria-hidden="true" />Now playing</span>
      <strong className="steam-presence-game">{playing.name}</strong>
      {recentPlaying?.playtime2WeeksMinutes > 0 && (
        <small title="Playtime in the last two weeks"><Clock3 size={12} aria-hidden="true" />
          {formatPlaytime(recentPlaying.playtime2WeeksMinutes, recentPlaying.playtime2WeeksHours)}
        </small>
      )}
    </span>
  </>

  let shelfNote = 'Loading recent games…'
  if (activity) {
    if (recentGames === null) shelfNote = 'Recent games are unavailable.'
    else shelfNote = recentGames?.length ? 'Only the current game was played recently.' : 'No games played in the last two weeks.'
  }
  // When only the live game is available, its cover already represents the entire shelf.
  const showShelf = mostPlayed.length > 0 || !recentGames?.length || otherRecent.length > 0

  return (
    <div className="steam-activity">
      <div className="steam-activity-overview" data-featured={Boolean(current && showShelf) || undefined}>
        {current?.appId ? (
          <button type="button" className="steam-now" aria-label={`View game details for ${playing.name}`}
            aria-describedby={`${panelId}-live`} aria-controls={panelId} aria-expanded={selectedGameId === playing.appId}
            onClick={event => openDetails(current, event)}>{playingContent}</button>
        ) : current ? <div className="steam-now">{playingContent}</div> : (
          <div className="steam-idle" role="status"><Radio size={15} aria-hidden="true" />
            {!activity ? 'Loading Steam activity…' : activity.presenceStatus === 'VISIBLE' ? 'No game shared' : 'Game status unavailable'}
          </div>
        )}
        {showShelf && <section className="steam-recent" aria-label="Steam game library">
          <div className="steam-recent-heading">
            {mostPlayed.length ? <div className="steam-library-switch" role="group" aria-label="Game shelf">
              <button type="button" aria-pressed={useRecent} onClick={() => changeView('recent')}>Recent</button>
              <button type="button" aria-pressed={!useRecent} onClick={() => changeView('most')}>Most played</button>
            </div> : <strong>Recent games</strong>}
            <small>{useRecent ? 'Last 2 weeks' : 'All time'}</small>
          </div>
          {tiles?.length ? (
            <ul key={useRecent ? 'recent' : 'most'} className="steam-recent-games"
              aria-label={useRecent ? 'Recently played games' : 'Most played games'}>
              {tiles.map(game => {
                const minutes = useRecent ? game.playtime2WeeksMinutes : game.playtimeForeverMinutes
                return <li key={game.appId}>
                  <button type="button" className="steam-recent-tile"
                    aria-label={`View game details for ${game.name}`} aria-controls={panelId}
                    aria-expanded={selectedGameId === game.appId}
                    onClick={event => openDetails(game, event)}>
                    <SteamGameIcon game={game} variant="cover" />
                    <span className="steam-tile-caption"><strong>{game.name}</strong><ChevronRight className="steam-tile-arrow" size={13} aria-hidden="true" />
                      {minutes > 0 && <small><Clock3 size={12} aria-hidden="true" />{formatPlaytime(minutes)}</small>}
                    </span>
                  </button>
                </li>
              })}
            </ul>
          ) : <p className="steam-activity-note">{shelfNote}</p>}
        </section>}
      </div>
      <section id={panelId} hidden={!selected} ref={detailRef} tabIndex={-1}
        className="steam-game-detail" aria-label={selected ? `${selected.name} details` : 'Game details'}
        onKeyDown={event => { if (event.key === 'Escape') closeDetails() }}>
        {selected && <>
          <header className="steam-detail-heading">
            <SteamGameIcon game={selected} variant="cover" className="steam-detail-cover" />
            <strong>{selected.name}</strong>
            <button type="button" className="steam-icon-action" aria-label="Close game details" onClick={closeDetails}>
              <X size={17} aria-hidden="true" />
            </button>
          </header>
          <div className="steam-detail-columns">
            {(Number.isFinite(selected.playtimeForeverMinutes) || Number.isFinite(selectedRecentMinutes)) && (
              <dl className="steam-detail-times">
                {Number.isFinite(selected.playtimeForeverMinutes) && <div>
                  <dt><Clock3 size={14} aria-hidden="true" />Total playtime</dt>
                  <dd>{formatPlaytime(selected.playtimeForeverMinutes, selected.playtimeForeverHours)}</dd>
                </div>}
                {Number.isFinite(selectedRecentMinutes) && <div>
                  <dt><History size={14} aria-hidden="true" />Last 2 weeks</dt>
                  <dd>{formatPlaytime(selectedRecentMinutes)}</dd>
                </div>}
              </dl>
            )}
            <div className="steam-detail-achievements">
              <h3><Trophy size={15} aria-hidden="true" />Achievements</h3>
              <GameAchievements key={`${selected.appId}-${refreshVersion}`} token={token} userId={userId} appId={selected.appId} />
            </div>
          </div>
        </>}
      </section>
    </div>
  )
}
