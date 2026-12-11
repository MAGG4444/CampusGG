import { useRef, useState } from 'react'
import { Gamepad2, RefreshCw } from 'lucide-react'
import { request } from '../api/request.js'
import useRiotDemoAccess from '../utils/useRiotDemoAccess.js'

const queueLabel = (queue) => ({ RANKED_SOLO_5x5: 'Ranked Solo/Duo', RANKED_FLEX_SR: 'Ranked Flex' }[queue] || queue)

export default function RiotDemoCard({ token, compact = false, embedded = false, access }) {
  const [stats, setStats] = useState(null)
  const [riotId, setRiotId] = useState('')
  const pending = useRef(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const detectedAccess = useRiotDemoAccess(token, access === undefined)
  const enabled = access ?? detectedAccess

  async function loadStats(event) {
    event.preventDefault()
    if (pending.current || !riotId.trim()) return
    pending.current = true
    setLoading(true)
    setStats(null)
    setError('')
    try {
      setStats(await request('/api/riot-demo/stats', {
        token, method: 'POST', body: JSON.stringify({ riotId: riotId.trim() }),
      }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to retrieve Riot stats.')
    } finally {
      pending.current = false
      setLoading(false)
    }
  }

  if (!token || !enabled) return null

  const content = (
    <>
      <p className="steam-copy">Private presentation demo · Look up North American League of Legends ranked statistics and the latest five matches using a Riot ID. This is a lookup, not a verified account connection.</p>
      <form className="riot-lookup-form" onSubmit={loadStats}>
        <label>Riot ID
          <input type="text" value={riotId} maxLength={30} placeholder="GameName#TAG" required disabled={loading} onChange={event => { setRiotId(event.target.value); setStats(null); setError('') }} />
        </label>
        <button className="steam-action steam-action-primary" type="submit" disabled={loading || !riotId.trim()}>
          <RefreshCw size={16} aria-hidden="true" /> {loading ? 'Loading…' : stats ? 'Refresh stats' : 'Load Riot stats'}
        </button>
      </form>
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
          <p className="steam-meta">Fetched {new Date(stats.fetchedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</p>
        </>
      )}
      <p className="steam-meta">Successful lookups are cached for up to five minutes.</p>
    </>
  )
  if (embedded) return <div className="riot-demo-panel">{content}</div>
  if (compact) return (
    <details className="friend-service">
      <summary>League of Legends <small>Riot ID lookup</small></summary>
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
