import { useEffect, useState } from 'react'
import { getFriendSteamStats } from '../api/steam.js'
import SteamActivity from './SteamActivity.jsx'
import { SteamLibraryCount, SteamProfileLink } from './SteamAccountInfo.jsx'

export default function FriendSteamStats({ token, userId, top = 5 }) {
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
      <SteamActivity key={userId} userId={userId} token={token} stats={stats} />
      <div className="friend-steam-footer">
        <SteamLibraryCount stats={stats} />
        <SteamProfileLink href={stats.profileUrl} />
      </div>
    </div>
  )
}
