import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import FriendSteamStats from './FriendSteamStats.jsx'
import RiotDemoCard from './RiotDemoCard.jsx'
import SteamLogo from './SteamLogo.jsx'

export default function FriendGameServices({ userId, token, steamLinked }) {
  const [steamOpen, setSteamOpen] = useState(false)
  return <section className="friend-services">
    <h3>Game services</h3>
    {steamLinked ? <details className="friend-service" onToggle={event => setSteamOpen(event.currentTarget.open)}>
      <summary className="steam-disclosure">
        <SteamLogo size={22} /> Steam <ChevronDown className="steam-disclosure-chevron" size={16} aria-hidden="true" />
      </summary>
      {steamOpen && <FriendSteamStats userId={userId} token={token} top={10} />}
    </details> : <p>Steam {steamLinked === false ? 'not linked' : 'status unavailable'}.</p>}
    <RiotDemoCard token={token} compact />
  </section>
}
