import { useEffect, useState } from 'react'
import { Clock3, Library } from 'lucide-react'
import { getFriendSteamStats } from '../api/steam.js'
import { formatPlaytime } from '../utils/steam.js'
import SteamActivity from './SteamActivity.jsx'
import { SteamLibraryCount, SteamProfileLink } from './SteamAccountInfo.jsx'

function recentPlaytimeMinutes(stats) {
  const seen = new Set()
  let total = 0
  for (const game of [...(stats.topGames ?? []), stats.cs2, stats.dota2]) {
    if (!game || seen.has(game.appId)) continue
    seen.add(game.appId)
    if (Number.isFinite(game.playtime2WeeksMinutes)) total += game.playtime2WeeksMinutes
  }
  return total
}

export default function FriendSteamStats({ token, userId, top = 5, autoSelectGame = false }) {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)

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

  return (
    <div className="friend-steam">
      <div className="friend-steam-footer">
        <div className="steam-summary-stats">
          <span className="steam-summary-stat">
            <Library size={15} aria-hidden="true" />
            <SteamLibraryCount stats={stats} />
          </span>
          <span className="steam-summary-stat" title="Playtime in the last two weeks">
            <Clock3 size={15} aria-hidden="true" />
            <strong>{formatPlaytime(recentPlaytimeMinutes(stats))}</strong>
            <small>last 2 weeks</small>
          </span>
        </div>
        <SteamProfileLink href={stats.profileUrl} label="Steam profile" />
      </div>
      <SteamActivity key={userId} userId={userId} token={token} stats={stats} autoSelect={autoSelectGame} />
    </div>
  )
}
