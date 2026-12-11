import { useId, useState } from 'react'
import { ChevronDown, Gamepad2 } from 'lucide-react'
import useRiotDemoAccess from '../utils/useRiotDemoAccess.js'
import FriendSteamStats from './FriendSteamStats.jsx'
import RiotDemoCard from './RiotDemoCard.jsx'
import SteamLogo from './SteamLogo.jsx'

function ServiceEmpty({ status, token, loading, steamLinked }) {
  let message = 'Sign in to view linked game services.'
  if (token) {
    if (loading) message = 'Loading game services…'
    else if (steamLinked === false) message = 'This player has not linked a Steam account.'
    else message = 'Steam status is unavailable right now.'
  }
  return <div className="friend-service-empty"><SteamLogo size={28} /><p>{message}</p><small>{status}</small></div>
}

export default function FriendGameServices({ userId, token, steamLinked, loading, tabbed = false }) {
  const [steamOpen, setSteamOpen] = useState(false)
  const [active, setActive] = useState('steam')
  const tabListId = useId()
  const riotEnabled = useRiotDemoAccess(token, tabbed)
  const steamLabel = <><SteamLogo size={22} /> Steam</>
  let status = 'Friends only'
  if (token) {
    status = loading ? 'Loading…' : steamLinked === false ? 'Not linked' : 'Status unavailable'
  }

  if (!tabbed) {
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

  const tabs = [{ id: 'steam', label: steamLabel }]
  if (riotEnabled) {
    tabs.push({
      id: 'riot',
      label: <><Gamepad2 size={19} aria-hidden="true" /> League of Legends <span className="friend-service-demo-tag">Riot ID lookup</span></>,
    })
  }
  const activeTab = active === 'riot' && !riotEnabled ? 'steam' : active

  function chooseTab(id) {
    setActive(id)
  }

  function handleTabKeyDown(event, index) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    let nextIndex = index
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = tabs.length - 1
    const nextId = tabs[nextIndex].id
    setActive(nextId)
    globalThis.document?.getElementById(`${tabListId}-${nextId}`)?.focus()
  }

  return <section className="friend-services friend-services-dashboard">
    <div className="friend-service-tabs" role="tablist" aria-label="Game services">
      {tabs.map((tab, index) => (
        <button key={tab.id} id={`${tabListId}-${tab.id}`} type="button" role="tab"
          className="friend-service-tab" aria-selected={activeTab === tab.id}
          aria-controls={`${tabListId}-panel`} tabIndex={activeTab === tab.id ? 0 : -1}
          onClick={() => chooseTab(tab.id)} onKeyDown={event => handleTabKeyDown(event, index)}>
          {tab.label}
        </button>
      ))}
    </div>
    <div id={`${tabListId}-panel`} className="friend-service-panel" role="tabpanel"
      aria-labelledby={`${tabListId}-${activeTab}`}>
      {activeTab === 'steam' ? (
        token && steamLinked
          ? <FriendSteamStats userId={userId} token={token} top={24} autoSelectGame />
          : <ServiceEmpty status={status} token={token} loading={loading} steamLinked={steamLinked} />
      ) : <RiotDemoCard token={token} embedded access={riotEnabled} />}
    </div>
  </section>
}
