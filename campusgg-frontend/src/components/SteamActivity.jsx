import { useEffect, useId, useRef, useState } from 'react'
import { Clock3, History, Radio, Trophy, X } from 'lucide-react'
import { getSteamAchievements, getSteamActivity } from '../api/steam.js'
import { formatPlaytime } from '../utils/steam.js'
import SteamGameIcon from './SteamGameIcon.jsx'
import './SteamActivity.css'

const ACTIVITY_INTERVAL = 60_000
const unlockDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' })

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

  const percent = result.total > 0 ? Math.round((result.unlocked / result.total) * 100) : 0

  return (
    <div className="steam-achievement-result">
      <div className="steam-achievement-progress">
        <progress aria-label="Achievement completion" value={result.unlocked} max={result.total} />
        <strong aria-label={`${result.unlocked} of ${result.total} unlocked`}>{result.unlocked} / {result.total}</strong>
        <span className="steam-achievement-percent" aria-hidden="true">{percent}%</span>
      </div>
      {result.recent.length > 0 && (
        <ul aria-label="Unlocked achievements">
          {result.recent.map((achievement, index) => {
            const { name, unlockedAt } = achievement
            const icon = achievement.iconUrl || achievement.icon || achievement.icon_url
            return (
              <li key={`${name}-${index}`}>
                {icon && <img className="steam-achievement-icon" src={icon} alt="" loading="lazy" decoding="async" />}
                <span className="steam-achievement-name" title={name}>{name}</span>
                {unlockedAt && <time dateTime={unlockedAt}>{unlockDate.format(new Date(unlockedAt))}</time>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default function SteamActivity({ token, userId, stats, refreshVersion = 0, autoSelect = false }) {
  const [activity, setActivity] = useState(null)
  const [selectedGameId, setSelectedGameId] = useState(null)
  const [view, setView] = useState(autoSelect ? 'most' : 'recent')
  const [autoSelectPaused, setAutoSelectPaused] = useState(false)
  const detailRef = useRef(null)
  const triggerRef = useRef(null)
  const focusDetailRef = useRef(false)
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

  const library = new Map()
  for (const game of [...(stats.topGames ?? []), stats.cs2, stats.dota2]) {
    if (game && !library.has(game.appId)) library.set(game.appId, game)
  }
  const mostPlayed = [...library.values()].sort((a, b) =>
    b.playtimeForeverMinutes - a.playtimeForeverMinutes || a.name.localeCompare(b.name))
  const recentGames = activity?.recentGames
  const playing = activity?.currentGame
  const recentPlaying = recentGames?.find(game => game.appId === playing?.appId)
  const current = playing && (recentPlaying ?? library.get(playing.appId) ?? playing)
  const recentList = [...(recentGames ?? [])].sort((a, b) =>
    (b.playtime2WeeksMinutes ?? 0) - (a.playtime2WeeksMinutes ?? 0) || a.name.localeCompare(b.name))
  const twoWeekGames = new Map()
  for (const game of [...(recentGames ?? []), ...library.values()]) {
    if (!game || !(game.playtime2WeeksMinutes > 0)) continue
    const existing = twoWeekGames.get(game.appId)
    twoWeekGames.set(game.appId, {
      ...existing,
      ...game,
      playtime2WeeksMinutes: Math.max(existing?.playtime2WeeksMinutes ?? 0, game.playtime2WeeksMinutes),
    })
  }
  const lastTwoWeeks = [...twoWeekGames.values()].sort((a, b) =>
    b.playtime2WeeksMinutes - a.playtime2WeeksMinutes || a.name.localeCompare(b.name))
  const tiles = view === 'most' ? mostPlayed : view === 'twoWeeks' ? lastTwoWeeks : recentList
  const firstGameId = tiles[0]?.appId ?? null
  const effectiveSelectedGameId = selectedGameId
    ?? (autoSelect && !autoSelectPaused ? firstGameId : null)
  const selected = effectiveSelectedGameId != null
    ? library.get(effectiveSelectedGameId)
      ?? recentGames?.find(game => game.appId === effectiveSelectedGameId)
      ?? (playing?.appId === effectiveSelectedGameId ? playing : null)
    : null
  const selectedRecent = selected && recentGames?.find(game => game.appId === selected.appId)
  const selectedRecentMinutes = selectedRecent?.playtime2WeeksMinutes ?? selected?.playtime2WeeksMinutes
  const selectedForeverMinutes = selected && (library.get(selected.appId)?.playtimeForeverMinutes
    ?? selected.playtimeForeverMinutes)

  useEffect(() => {
    if (effectiveSelectedGameId == null || !focusDetailRef.current || !detailRef.current) return
    focusDetailRef.current = false
    detailRef.current.focus({ preventScroll: true })
    detailRef.current.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }, [effectiveSelectedGameId])

  if (activity?.status === 'NOT_LINKED') return null

  function openDetails(game, event) {
    triggerRef.current = event?.currentTarget ?? null
    if (effectiveSelectedGameId === game.appId) {
      closeDetails()
      return
    }
    focusDetailRef.current = true
    setSelectedGameId(game.appId)
    setAutoSelectPaused(false)
  }

  function closeDetails() {
    setSelectedGameId(null)
    setAutoSelectPaused(true)
    triggerRef.current?.focus()
  }

  function changeView(next) {
    if (next === view) return
    setView(next)
    setSelectedGameId(null)
    setAutoSelectPaused(false)
    focusDetailRef.current = false
  }

  let shelfNote = 'Loading recent games…'
  if (activity) {
    if (view === 'most') shelfNote = 'No games in this Steam library.'
    else if (view === 'twoWeeks') shelfNote = 'No playtime in the last two weeks.'
    else if (recentGames === null) shelfNote = 'Recent games are unavailable.'
    else shelfNote = 'No games played in the last two weeks.'
  }

  const activityStatus = !activity
    ? 'Loading Steam activity…'
    : activity.presenceStatus === 'VISIBLE' ? 'No game shared' : 'Game status unavailable'
  const nowPlayingLabel = playing && (
    <>
      <i aria-hidden="true" />
      <span>Now playing</span>
      <strong title={playing.name}>{playing.name}</strong>
      {recentPlaying?.playtime2WeeksMinutes > 0 && (
        <small><Clock3 size={11} aria-hidden="true" />{formatPlaytime(recentPlaying.playtime2WeeksMinutes)}</small>
      )}
    </>
  )

  return (
    <div className="steam-activity">
      <div className="steam-recent-heading">
        <div className="steam-library-switch" role="group" aria-label="Game shelf">
          <button type="button" aria-pressed={view === 'recent'} onClick={() => changeView('recent')}>Recent</button>
          <button type="button" aria-pressed={view === 'most'} onClick={() => changeView('most')}>Most played</button>
          <button type="button" aria-pressed={view === 'twoWeeks'} onClick={() => changeView('twoWeeks')}>Last 2 weeks</button>
        </div>
        {playing && current?.appId ? (
          <button type="button" className="steam-now-chip" onClick={event => openDetails(current, event)}
            aria-label={`View game details for ${playing.name}`}>{nowPlayingLabel}</button>
        ) : playing ? (
          <span className="steam-now-chip">{nowPlayingLabel}</span>
        ) : (
          <small className="steam-activity-status"><Radio size={13} aria-hidden="true" />{activityStatus}</small>
        )}
      </div>
      {tiles.length ? (
        <ul key={view} className="steam-recent-games"
          aria-label={view === 'most' ? 'Most played games' : view === 'twoWeeks' ? 'Games played in the last two weeks' : 'Recently played games'}>
          {tiles.map(game => {
            const minutes = view === 'most' ? game.playtimeForeverMinutes : game.playtime2WeeksMinutes
            const isCurrent = playing?.appId === game.appId
            return (
              <li key={game.appId}>
                <button type="button" className="steam-recent-tile"
                  aria-label={`View game details for ${game.name}`} aria-controls={panelId}
                  aria-expanded={effectiveSelectedGameId === game.appId}
                  onClick={event => openDetails(game, event)}>
                  <span className="steam-cover-wrap">
                    <SteamGameIcon game={game} variant="cover" />
                    {isCurrent && <span className="steam-card-live" title="Now playing" aria-hidden="true"><i /></span>}
                  </span>
                  <span className="steam-tile-caption">
                    <strong title={game.name}>{game.name}</strong>
                    {minutes > 0 && <small><Clock3 size={11} aria-hidden="true" />{formatPlaytime(minutes)}</small>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : <p className="steam-activity-note">{shelfNote}</p>}
      <section id={panelId} hidden={!selected} ref={detailRef} tabIndex={-1}
        className="steam-game-detail" aria-label={selected ? `${selected.name} details` : 'Game details'}
        onKeyDown={event => { if (event.key === 'Escape') closeDetails() }}>
        {selected && <>
          <header className="steam-detail-heading">
            <SteamGameIcon game={selected} variant="cover" className="steam-detail-cover" />
            <div className="steam-detail-title">
              <strong title={selected.name}>{selected.name}</strong>
              {playing?.appId === selected.appId && (
                <span className="steam-detail-live"><i aria-hidden="true" />Now playing</span>
              )}
            </div>
            {(Number.isFinite(selectedForeverMinutes) || Number.isFinite(selectedRecentMinutes)) && (
              <dl className="steam-detail-times">
                {Number.isFinite(selectedForeverMinutes) && <div>
                  <dt><Clock3 size={14} aria-hidden="true" />Total playtime</dt>
                  <dd>{formatPlaytime(selectedForeverMinutes)}</dd>
                </div>}
                {Number.isFinite(selectedRecentMinutes) && <div>
                  <dt><History size={14} aria-hidden="true" />Last 2 weeks</dt>
                  <dd>{formatPlaytime(selectedRecentMinutes)}</dd>
                </div>}
              </dl>
            )}
            <button type="button" className="steam-icon-action" aria-label="Close game details" onClick={closeDetails}>
              <X size={17} aria-hidden="true" />
            </button>
          </header>
          <div className="steam-detail-achievements">
            <h3><Trophy size={15} aria-hidden="true" />Achievements</h3>
            <GameAchievements key={`${selected.appId}-${refreshVersion}`} token={token} userId={userId} appId={selected.appId} />
          </div>
        </>}
      </section>
    </div>
  )
}
