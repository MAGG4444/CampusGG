import { useEffect, useState } from 'react'
import { Gamepad2, RefreshCw } from 'lucide-react'
import { request } from '../api/request.js'

const queueLabel = (queue) => ({ RANKED_SOLO_5x5: 'Ranked Solo/Duo', RANKED_FLEX_SR: 'Ranked Flex' }[queue] || queue)

export default function RiotDemoCard({ token, compact = false }) {
  const [enabled, setEnabled] = useState(false)
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    request('/api/riot-demo/access', { token, signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setEnabled(result.enabled === true) })
      .catch(() => { if (!controller.signal.aborted) setEnabled(false) })
    return () => controller.abort()
  }, [token])

  async function loadStats() {
    setLoading(true)
    setError('')
    try {
      setStats(await request('/api/riot-demo/stats', { token }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to retrieve Riot stats.')
    } finally {
      setLoading(false)
    }
  }

  if (!token || !enabled) return null

  const content = (
    <>
      <p className="steam-copy">Development demo · Live Riot API statistics for a configured test account. Account ownership is not verified.</p>
      {error && <p className="profile-error" role="alert">{error}</p>}
      {stats && (
        <>
          <h3>{stats.riotId}</h3>
          <div className="steam-highlights">
            {stats.ranks.map(rank => (
              <div className="steam-highlight" key={rank.queueType}>
                <div>
                  <strong>{queueLabel(rank.queueType)}</strong>
                  <span>{rank.tier} {rank.rank} · {rank.leaguePoints} LP</span>
                  <span>{rank.wins} W / {rank.losses} L · {rank.wins + rank.losses ? Math.round(100 * rank.wins / (rank.wins + rank.losses)) : 0}% win rate</span>
                </div>
              </div>
            ))}
          </div>
          {!stats.ranks.length && <p className="steam-copy">No ranked League entries found.</p>}
          <h3>Recent matches</h3>
          <ol className="steam-games">
            {stats.matches.map(match => (
              <li key={match.id}>
                <span className="steam-game-name">{match.champion} · {match.mode}</span>
                <span className="steam-game-time">{match.kills}/{match.deaths}/{match.assists} · {match.win ? 'Win' : 'Loss'}</span>
              </li>
            ))}
          </ol>
          {!stats.matchHistoryAvailable && <p className="steam-copy">Some recent matches are currently unavailable.</p>}
          {stats.matchHistoryAvailable && !stats.matches.length && <p className="steam-copy">No recent League matches found.</p>}
          <p className="steam-meta">Fetched {new Date(stats.fetchedAt).toLocaleString()}</p>
        </>
      )}
      <button className="steam-action steam-action-primary" type="button" onClick={loadStats} disabled={loading}>
        <RefreshCw size={16} aria-hidden="true" /> {loading ? 'Loading…' : stats ? 'Refresh stats' : 'Load Riot stats'}
      </button>
    </>
  )
  if (compact) return (
    <details className="friend-service">
      <summary>League of Legends <small>Demo account</small></summary>
      {content}
    </details>
  )
  return (
    <section className="profile-section profile-steam" aria-labelledby="riot-demo-heading">
      <div className="steam-heading-row">
        <Gamepad2 size={24} aria-hidden="true" />
        <h2 id="riot-demo-heading">Riot Games — League of Legends</h2>
      </div>
      {content}
    </section>
  )
}
