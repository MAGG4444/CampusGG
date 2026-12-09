import { useEffect, useState } from 'react'
import { request } from '../api/request.js'
import { formatPlaytime } from '../utils/steam.js'
import RiotDemoCard from './RiotDemoCard.jsx'

function SteamPlaytime({ path, token }) {
  const [stats, setStats] = useState(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    request(path + '/steam', { token, signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setStats(data) })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [path, token, attempt])

  if (failed || stats?.status === 'UNAVAILABLE') return <p role="status">
    Steam playtime is unavailable. <button type="button" className="connection-back-link" onClick={() => {
      setStats(null)
      setFailed(false)
      setAttempt(n => n + 1)
    }}>Retry</button>
  </p>
  if (!stats) return <p role="status">Loading playtime...</p>
  if (stats.status === 'NOT_LINKED') return <p>No Steam account linked.</p>
  if (!stats.games.length) return <p>No public playtime available.</p>
  return <ol className="friend-steam-games" aria-label="Most played Steam games">
    {stats.games.map(game => <li key={game.appId}>
      <span>{game.name}</span><span>{formatPlaytime(game.minutes)}</span>
    </li>)}
  </ol>
}

export default function FriendGameServices({ path, token, steamLinked }) {
  const [visited, setVisited] = useState(false)
  return <section className="friend-services">
    <h3>Game services</h3>
    {steamLinked ? <details className="friend-service" onToggle={event => {
      if (event.currentTarget.open) setVisited(true)
    }}>
      <summary>Steam <small>Most played</small></summary>
      {visited && <SteamPlaytime path={path} token={token} />}
    </details> : <p>Steam {steamLinked === false ? 'not linked' : 'status unavailable'}.</p>}
    <RiotDemoCard token={token} compact />
  </section>
}
