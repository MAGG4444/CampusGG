import { useEffect, useId, useState } from 'react'
import { ExternalLink, Gamepad2 } from 'lucide-react'
import { getFriendSteamStats } from '../api/steam.js'
import { formatPlaytime, steamSyncedLabel } from '../utils/steam.js'
import './FriendSteamStats.css'

function GameIcon({ game, size = 28 }) {
  if (game.iconUrl) {
    return (
      <img
        src={game.iconUrl}
        alt=""
        width={size}
        height={size}
        loading="lazy"
      />
    )
  }

  return (
    <span className="friend-steam-game-icon" aria-hidden="true">
      <Gamepad2 size={Math.round(size * 0.6)} />
    </span>
  )
}

export default function FriendSteamStats({ token, userId, top = 5 }) {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const headingId = useId()

  useEffect(() => {
    if (!token || !userId) return undefined

    const controller = new AbortController()
    let active = true

    getFriendSteamStats(token, userId, { top, signal: controller.signal })
      .then(next => {
        if (active) setStats(next)
      })
      .catch(error => {
        if (active && error?.name !== 'AbortError') setStats(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [token, userId, top])

  if (!token || !userId) return null

  if (loading) {
    return (
      <section className="friend-steam" aria-busy="true">
        <p className="friend-steam-loading" role="status">Loading Steam stats…</p>
      </section>
    )
  }

  // Unlinked, private, unavailable, and failed lookups stay out of the profile.
  if (!stats || stats.status !== 'OK') return null

  const highlights = [stats.cs2, stats.dota2].filter(Boolean)
  const games = Array.isArray(stats.topGames) ? stats.topGames : []
  const meta = [
    Number.isInteger(stats.gameCount) ? `${stats.gameCount} games` : null,
    steamSyncedLabel(stats.fetchedAt),
  ].filter(Boolean).join(' · ')

  return (
    <section className="friend-steam" aria-labelledby={headingId}>
      <div className="friend-steam-heading">
        <Gamepad2 size={20} aria-hidden="true" />
        <h4 id={headingId}>Steam</h4>
        {stats.profileUrl && (
          <a className="friend-steam-profile" href={stats.profileUrl}
            target="_blank" rel="noreferrer">
            View profile
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        )}
      </div>

      {highlights.length > 0 && (
        <div className="friend-steam-highlights">
          {highlights.map(game => (
            <div className="friend-steam-highlight" key={game.appId}>
              <GameIcon game={game} size={34} />
              <span>
                <strong>{game.name}</strong>
                <small>
                  {formatPlaytime(
                    game.playtimeForeverMinutes,
                    game.playtimeForeverHours,
                  )}
                </small>
              </span>
            </div>
          ))}
        </div>
      )}

      {games.length > 0 && (
        <>
          <h5>Most played</h5>
          <ol className="friend-steam-games">
            {games.map(game => (
              <li key={game.appId}>
                <GameIcon game={game} />
                <span className="friend-steam-game-name">{game.name}</span>
                <span className="friend-steam-game-time">
                  {formatPlaytime(
                    game.playtimeForeverMinutes,
                    game.playtimeForeverHours,
                  )}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}

      <p className="friend-steam-meta">{meta}</p>
    </section>
  )
}
