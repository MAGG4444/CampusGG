import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import FriendSteamStats from './FriendSteamStats.jsx'
import RiotDemoCard from './RiotDemoCard.jsx'
import SteamLogo from './SteamLogo.jsx'

export default function FriendGameServices({ userId, token, steamLinked, loading }) {
  const [steamOpen, setSteamOpen] = useState(false)
  const steamLabel = <><SteamLogo size={22} /> Steam</>
  let status = 'Friends only'
  if (token) {
    status = loading ? 'Loading…' : steamLinked === false ? 'Not linked' : 'Status unavailable'
  }

  return <section className="friend-services">
    <h3>Game services</h3>
    <div className="friend-service-grid">
      {token && steamLinked ? (
        <details className="friend-service" onToggle={event => setSteamOpen(event.currentTarget.open)}>
          <summary className="steam-disclosure">
            {steamLabel} <ChevronDown className="steam-disclosure-chevron" size={16} aria-hidden="true" />
          </summary>
          {steamOpen && <FriendSteamStats userId={userId} token={token} top={10} />}
        </details>
      ) : (
        <div className="friend-service friend-service-status">{steamLabel}<small>{status}</small></div>
      )}
      {token && <RiotDemoCard token={token} compact />}
    </div>
  </section>
}
