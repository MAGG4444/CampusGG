import { useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import LobbyFeed from '../components/LobbyFeed.jsx'
import './Lobby.css'

let lastFeed

function Lobby() {
  const { key } = useLocation()
  const { token, user } = useAuth()
  const restore = lastFeed?.key === key && lastFeed.token === token ? lastFeed.view : null
  function remember(view) {
    lastFeed = { key, token, view }
  }
  return (
    <div className="lobby-main-wrapper">
      <LobbyFeed key={user?.id ?? 'guest'} restore={restore} onRemember={remember} />
    </div>
  )
}

export default Lobby
