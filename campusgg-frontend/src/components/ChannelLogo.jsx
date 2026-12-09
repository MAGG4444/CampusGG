import { Gamepad2 } from 'lucide-react'
import { gameKey } from '../utils/profile.js'
import './ChannelLogo.css'

import apex from '../assets/game-icons/apex-legends-icon-light.webp'
import cs2 from '../assets/game-icons/counter-strike-2.webp'
import dota2 from '../assets/game-icons/dota2-dark.png'
import itTakesTwo from '../assets/game-icons/it_takes_two_icon_245664.png'
import league from '../assets/game-icons/league-of-legends-icon.webp'
import minecraft from '../assets/game-icons/minecraft.webp'
import overwatch from '../assets/game-icons/overwatch-2-icon-light.webp'
import rocketLeague from '../assets/game-icons/rocket-league.webp'
import stardewValley from '../assets/game-icons/stardew-valley-icon-transparent.webp'
import valorant from '../assets/game-icons/valorant-icon.png'

const channelIcons = {
  'apex-legends': apex,
  'counter-strike-2': cs2,
  dota: dota2,
  'it-takes-two': itTakesTwo,
  'league-of-legends': league,
  minecraft,
  'overwatch-2': overwatch,
  'rocket-league': rocketLeague,
  'stardew-valley': stardewValley,
  valorant,
}

const gameSlugs = { apex: 'apex-legends', cs2: 'counter-strike-2', 'dota 2': 'dota' }

export default function ChannelLogo({ channel, game, fallback, small = false, size = '' }) {
  const key = gameKey(game)
  const slug = channel?.slug ?? (gameSlugs[key] || key.replaceAll(' ', '-'))
  const icon = Object.hasOwn(channelIcons, slug) ? channelIcons[slug] : undefined
  if (!icon && fallback !== undefined) return fallback

  return <span className={`community-logo ${small ? 'community-logo-small' : ''} ${size ? `community-logo-${size}` : ''}`} title={game || undefined}>
    {icon ? <img src={icon} alt={game || ''} /> : <Gamepad2 size={small ? 16 : 23} aria-hidden="true" />}
  </span>
}
