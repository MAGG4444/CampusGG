import { useId } from 'react'
import { Ellipsis } from 'lucide-react'
import { useForumChannels } from '../context/forumChannelsContext.js'
import { channelForGame } from '../utils/channelPresentation.js'
import { sameGame } from '../utils/profile.js'
import ChannelLogo from './ChannelLogo.jsx'
import ChatAvatar from './chat/ChatAvatar.jsx'
import FriendGameServices from './FriendGameServices.jsx'
import ProfileUniversity from './ProfileUniversity.jsx'

function gameProfiles(person) {
  if (person.gamingProfiles) return person.gamingProfiles
  const games = person.profileGames?.length ? person.profileGames : [person.game].filter(Boolean)
  return games.map(game => sameGame(game, person.game)
    ? { game, preferredRoles: person.preferredRoles, experienceLevel: person.experienceLevel }
    : { game })
}

export default function PlayerProfileLayout({
  person, online, relationship, contact, tools, headerFeedback, loading, serviceToken, children,
}) {
  const channels = useForumChannels()?.channels ?? []
  const games = gameProfiles(person)
  const gameGroup = useId()

  return (
    <section className="selected-friend-profile">
      <header className="friend-identity">
        <ChatAvatar name={person.name} userId={person.id} profilePictureVersion={person.profilePictureVersion} online={online} size="profile" />
        <div className="friend-identity-name">
          <h3>{person.name}</h3>
          {person.username && <p>@{person.username}</p>}
          <ProfileUniversity name={person.universityName} />
          {relationship && <span className="friend-identity-relationship">{relationship}</span>}
        </div>
        {contact && <div className="connection-actions friend-contact">{contact}</div>}
        {tools}
        {headerFeedback}
      </header>
      <section>
        <h3>Bio</h3>
        <p>{person.bio || (person.bio == null && loading ? 'Loading bio...' : 'No bio yet.')}</p>
      </section>
      <section>
        <h3>Game Profile</h3>
        {games.length ? (
          <ul className="friend-game-grid">
            {games.map(profile => {
              const name = (
                <h4 className="friend-game-name">
                  <span aria-hidden="true"><ChannelLogo channel={channelForGame(channels, profile.game)} game={profile.game} small /></span>
                  {profile.game}
                </h4>
              )
              const hasRoles = Boolean(profile.preferredRoles?.length)
              return (
                <li key={`${person.id}:${profile.game}`}>
                  {hasRoles || profile.experienceLevel ? (
                    <details name={gameGroup}>
                      <summary>{name}<Ellipsis size={18} className="friend-game-more" aria-hidden="true" /></summary>
                      <dl className="friend-game-facts">
                        {hasRoles && <div><dt>Preferred roles</dt><dd>{profile.preferredRoles.join(', ')}</dd></div>}
                        {profile.experienceLevel && <div><dt>Experience</dt><dd>{profile.experienceLevel}</dd></div>}
                      </dl>
                    </details>
                  ) : name}
                </li>
              )
            })}
          </ul>
        ) : <p>{!person.gamingProfiles && loading ? 'Loading game profiles...' : 'No game profiles yet.'}</p>}
      </section>
      <FriendGameServices key={person.id} userId={person.id} token={serviceToken} steamLinked={person.steamLinked} loading={loading} />
      {children}
    </section>
  )
}
