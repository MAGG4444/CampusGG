import { Gamepad2 } from 'lucide-react'

import cs2 from '../assets/game-icons/counter-strike-2.webp'
import dota2 from '../assets/game-icons/dota2-dark.png'
import league from '../assets/game-icons/league-of-legends-icon.webp'
import minecraft from '../assets/game-icons/minecraft.webp'
import overwatch from '../assets/game-icons/overwatch-2-icon-light.webp'
import rocketLeague from '../assets/game-icons/rocket-league.webp'
import stardewValley from '../assets/game-icons/stardew-valley-icon-transparent.webp'
import valorant from '../assets/game-icons/valorant-icon.png'

const channelIcons = {
  'counter-strike-2': cs2,
  dota: dota2,
  'league-of-legends': league,
  minecraft,
  'overwatch-2': overwatch,
  'rocket-league': rocketLeague,
  'stardew-valley': stardewValley,
  valorant,
}

export default function ChannelLogo({ channel, small = false, size = '' }) {
  const icon = channelIcons[channel?.slug]
  return <span className={`community-logo ${small ? 'community-logo-small' : ''} ${size ? `community-logo-${size}` : ''}`}>
    {icon ? <img src={icon} alt="" /> : <Gamepad2 size={small ? 16 : 23} aria-hidden="true" />}
  </span>
}
