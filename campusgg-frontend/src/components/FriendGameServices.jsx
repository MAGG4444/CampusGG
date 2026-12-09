import { useState } from 'react'
import FriendSteamStats from './FriendSteamStats.jsx'
import RiotDemoCard from './RiotDemoCard.jsx'

export default function FriendGameServices({ userId, token, steamLinked }) {
  const [visited, setVisited] = useState(false)
  return <section className="friend-services">
    <h3>Game services</h3>
    {steamLinked ? <details className="friend-service" onToggle={event => {
      if (event.currentTarget.open) setVisited(true)
    }}>
      <summary>Steam <small>Most played</small></summary>
      {visited && <FriendSteamStats userId={userId} token={token} top={10} />}
    </details> : <p>Steam {steamLinked === false ? 'not linked' : 'status unavailable'}.</p>}
    <RiotDemoCard token={token} compact />
  </section>
}
