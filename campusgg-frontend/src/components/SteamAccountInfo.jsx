import { ExternalLink } from 'lucide-react'
import { steamSyncedLabel } from '../utils/steam.js'
import './SteamProfile.css'

export function SteamProfileLink({ href, label }) {
  if (!href) return null
  return (
    <a className={label ? 'steam-profile-link' : 'steam-icon-action'} href={href} target="_blank" rel="noreferrer"
      aria-label="Open Steam profile" title="Open Steam profile">
      {label && <span>{label}</span>}
      <ExternalLink size={label ? 15 : 17} aria-hidden="true" />
    </a>
  )
}

export function SteamLibraryCount({ stats }) {
  if (!Number.isInteger(stats?.gameCount)) return null
  return (
    <span className="steam-library-count" title={steamSyncedLabel(stats.fetchedAt)}>
      {stats.gameCount} {stats.gameCount === 1 ? 'game' : 'games'}
    </span>
  )
}
