import { useState } from 'react'
import ChannelLogo from './ChannelLogo.jsx'
import './SteamGameIcon.css'

export default function SteamGameIcon({ game, size = 28, variant = 'icon', className = '' }) {
  const [failedCover, setFailedCover] = useState('')
  const [failedIcon, setFailedIcon] = useState('')
  const isCover = variant === 'cover'
  const coverUrl = isCover && Number.isInteger(game.appId) && game.appId > 0 && game.appId <= 0xffffffff
    ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${game.appId}/header.jpg`
    : ''
  const showCover = coverUrl && coverUrl !== failedCover
  const iconUrl = game.iconUrl && game.iconUrl !== failedIcon ? game.iconUrl : ''
  const name = (game.name || '').replace(/[™®]/g, '').trim()
  const initials = name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()
  const classes = ['steam-artwork', isCover ? 'steam-artwork-cover' : 'steam-game-icon', className].filter(Boolean).join(' ')

  return (
    <span className={classes} style={{ '--steam-icon-size': `${size}px` }} aria-hidden="true">
      {showCover ? (
        <img className="steam-artwork-capsule" key={coverUrl} src={coverUrl}
          alt="" loading="lazy" decoding="async" onError={() => setFailedCover(coverUrl)} />
      ) : iconUrl ? (
        <img className="steam-artwork-icon" key={iconUrl} src={iconUrl}
          alt="" loading="lazy" decoding="async" onError={() => setFailedIcon(iconUrl)} />
      ) : (
        <ChannelLogo game={name} fallback={<span className="steam-artwork-initials">{initials || '?'}</span>} />
      )}
    </span>
  )
}
