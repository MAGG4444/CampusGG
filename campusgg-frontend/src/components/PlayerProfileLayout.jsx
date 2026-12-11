import { useId } from 'react'
import { Ellipsis } from 'lucide-react'
import { useForumChannels } from '../context/forumChannelsContext.js'
import { channelForGame } from '../utils/channelPresentation.js'
import { sameGame } from '../utils/profile.js'
import ChannelLogo from './ChannelLogo.jsx'
import ChatAvatar from './chat/ChatAvatar.jsx'
import FriendGameServices from './FriendGameServices.jsx'
import ProfileUniversity from './ProfileUniversity.jsx'
import './FriendProfile.css'

function gameProfiles(person) {
  if (person.gamingProfiles) return person.gamingProfiles
  const games = person.profileGames?.length ? person.profileGames : [person.game].filter(Boolean)
  return games.map(game => sameGame(game, person.game)
    ? { game, preferredRoles: person.preferredRoles, experienceLevel: person.experienceLevel }
    : { game })
}

function ProfileIdentity({ person, online, relationship, dashboard = false, children }) {
  return (
    <header className={`friend-identity${dashboard ? ' profile-identity' : ''}`}>
      <ChatAvatar name={person.name} userId={person.id} profilePictureVersion={person.profilePictureVersion} online={online} size="profile" />
      <div className="friend-identity-name">
        <h3 title={person.name}>{person.name}</h3>
        {person.username && <p>@{person.username}</p>}
        <ProfileUniversity name={person.universityName} />
        {relationship && <span className="friend-identity-relationship">{relationship}</span>}
      </div>
      {children}
    </header>
  )
}

function ProfileBio({ person, loading, compact = false }) {
  const hasBio = typeof person.bio === 'string' && person.bio.trim().length > 0
  const bio = hasBio ? person.bio : person.bio == null && loading ? 'Loading bio...' : 'No bio yet.'
  const isEmpty = !hasBio && !(person.bio == null && loading)

  return (
    <section className={compact ? 'profile-bio-block' : undefined}>
      <h3>Bio</h3>
      <p className={compact && isEmpty ? 'profile-bio-empty' : undefined}>{bio}</p>
    </section>
  )
}

function ProfileGames({ person, games, channels, gameGroup, loading, label, listClassName }) {
  return (
    <section className={listClassName ? 'profile-games-block' : undefined}>
      <h3>{label}</h3>
      {games.length ? (
        <ul className={['friend-game-grid', listClassName].filter(Boolean).join(' ')}>
          {games.map(profile => {
            const name = (
              <h4 className="friend-game-name" title={profile.game}>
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
  )
}

export default function PlayerProfileLayout({
  person, online, relationship, contact, tools, headerFeedback, loading, serviceToken, footer, children,
  variant = 'default',
}) {
  const channels = useForumChannels()?.channels ?? []
  const games = gameProfiles(person)
  const gameGroup = useId()
  const dashboard = variant === 'dashboard'

  if (dashboard) {
    return (
      <section className="selected-friend-profile friend-profile-dashboard">
        <aside className="profile-summary-card">
          <ProfileIdentity person={person} online={online} relationship={relationship} dashboard />
          {(contact || tools) && (
            <div className="profile-action-row">
              {contact && <div className="connection-actions friend-contact">{contact}</div>}
              {tools}
            </div>
          )}
          {headerFeedback}
          <ProfileBio person={person} loading={loading} compact />
          <ProfileGames person={person} games={games} channels={channels} gameGroup={gameGroup}
            loading={loading} label="Main Games" listClassName="friend-game-list" />
          {footer}
        </aside>
        <div className="profile-main-stage">
          <FriendGameServices key={person.id} userId={person.id} token={serviceToken}
            steamLinked={person.steamLinked} loading={loading} tabbed />
          {children}
        </div>
      </section>
    )
  }

  return (
    <section className="selected-friend-profile">
      <ProfileIdentity person={person} online={online} relationship={relationship}>
        {contact && <div className="connection-actions friend-contact">{contact}</div>}
        {tools}
        {headerFeedback}
      </ProfileIdentity>
      <ProfileBio person={person} loading={loading} />
      <ProfileGames person={person} games={games} channels={channels} gameGroup={gameGroup}
        loading={loading} label="Game Profile" />
      <FriendGameServices key={person.id} userId={person.id} token={serviceToken}
        steamLinked={person.steamLinked} loading={loading} />
      {children}
      {footer}
    </section>
  )
}
