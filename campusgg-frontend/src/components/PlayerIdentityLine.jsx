import { canonicalGameName, gameKey } from '../utils/profile.js'

export default function PlayerIdentityLine({ person, viewerGames = [] }) {
  const matches = new Set((person.profileGames ?? []).map(gameKey))
  const games = []
  for (const game of viewerGames) {
    const key = gameKey(game)
    if (key && matches.delete(key)) games.push(canonicalGameName(game))
    if (games.length === 2) break
  }
  return <small className="player-identity-line">{[`@${person.username}`, ...games].join(' \u00b7 ')}</small>
}
