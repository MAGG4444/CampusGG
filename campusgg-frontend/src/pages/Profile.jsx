import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, Gamepad2, PencilLine, Plus, ShieldCheck } from 'lucide-react'
import ThemeLamp from '../components/ThemeLamp.jsx'
import ChannelLogo from '../components/ChannelLogo.jsx'
import ProfileUniversity from '../components/ProfileUniversity.jsx'
import ModerationNotices from '../components/ModerationNotices.jsx'
import DeleteAccount from '../components/DeleteAccount.jsx'
import { useForumChannels } from '../context/forumChannelsContext.js'
import { channelForGame } from '../utils/channelPresentation.js'
import { useAuth } from '../context/useAuth.js'
import ProfileEditor, { ProfileLeaveDialog } from '../components/ProfileEditor.jsx'
import SteamCard from '../components/SteamCard.jsx'
import RiotDemoCard from '../components/RiotDemoCard.jsx'
import { useProfileEditor } from '../hooks/useProfileEditor.js'
import { useModerationNotices } from '../hooks/useModerationNotices.js'
import { steamLinkFeedback } from '../utils/steam.js'
import './Profile.css'

function ProfileContent({ user }) {
  const { signOut, deleteAccount, updateProfile, token } = useAuth()
  const editor = useProfileEditor(user, updateProfile)
  const notices = useModerationNotices(token)
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [steamNotice] = useState(() => steamLinkFeedback(searchParams))
  const [section, setSection] = useState(() => searchParams.has('steam') ? 'Game services' : 'Gaming')
  const channels = useForumChannels()?.channels ?? []
  const games = user.gamingProfiles ?? []
  const profileName = user.displayName || user.username
  const avatarInitial = profileName.charAt(0).toUpperCase()

  useEffect(() => {
    if (!searchParams.has('steam')) return

    const next = new URLSearchParams(searchParams)
    next.delete('steam')
    next.delete('reason')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  function handleSignOut() {
    if (!editor.discard()) return
    navigate('/', { replace: true, flushSync: true })
    signOut()
  }

  async function handleDeleteAccount(password) {
    if (await deleteAccount(password)) navigate('/', { replace: true })
  }

  return (
    <div className="profile-page page-enter">
      <ProfileLeaveDialog blocker={editor.blocker} />
      <section className="profile-shell" aria-labelledby="profile-title">
        <header className="profile-header">
          <ThemeLamp />
          <div className="profile-avatar" role="img" aria-label={`${profileName}'s profile avatar`}>
            {user.profilePictureVersion ? <img src={`${import.meta.env.VITE_API_URL || 'http://localhost:3000'}/users/${encodeURIComponent(user.id)}/avatar?v=${encodeURIComponent(user.profilePictureVersion)}`} alt="" /> : avatarInitial}
          </div>
          <div className="profile-identity">
            <h1 id="profile-title">{profileName}</h1>
            <div className="profile-identity-meta">
              <p className="profile-username">@{user.username}</p>
              <ProfileUniversity name={user.universityName} />
            </div>
            {user.bio && <p className="profile-bio">{user.bio}</p>}
            {!editor.editing && <div className="profile-identity-actions">
              <button className="profile-edit-button" type="button" onClick={editor.begin}>
                <PencilLine size={15} aria-hidden="true" /> Edit Profile
              </button>
              <Link className="profile-content" to="/my-content">My Content <ArrowUpRight size={16} aria-hidden="true" /></Link>
              {user.isAdmin === true && <Link className="profile-content" to="/admin/reports"><ShieldCheck size={16} aria-hidden="true" /> Review reports</Link>}
              <button className="profile-signout" type="button" onClick={handleSignOut}>Sign Out</button>
            </div>}
          </div>
        </header>

        <div aria-live="polite" aria-atomic="true">
          {editor.feedback && (
            <p role={editor.feedback.type === 'error' ? 'alert' : 'status'}
              className={editor.feedback.type === 'error'
                ? 'profile-error profile-feedback'
                : 'profile-success profile-feedback'}>
              {editor.feedback.message}
            </p>
          )}
          {steamNotice && (
            <p role={steamNotice.type === 'error' ? 'alert' : 'status'}
              className={steamNotice.type === 'error'
                ? 'profile-error profile-feedback'
                : 'profile-success profile-feedback'}>
              {steamNotice.message}
            </p>
          )}
        </div>

        {editor.editing ? <ProfileEditor editor={editor} user={user} /> : <>
          <nav className="profile-sections" aria-label="Profile sections">
            {['Gaming', 'Game services', 'Account'].map(item => <button key={item} type="button"
              aria-current={section === item ? 'page' : undefined} onClick={() => setSection(item)}>
              {item}{item === 'Account' && notices.unreadCount > 0 && <>
                <span className="profile-unread-dot" aria-hidden="true" />
                <span className="sr-only">, unread notices</span>
              </>}
            </button>)}
          </nav>
          <div key={section} className="profile-panel page-enter">
            {section === 'Gaming' && <section aria-labelledby="gaming-heading">
              <div className="profile-section-heading"><h2 id="gaming-heading">Gaming profile</h2>
                <button className="profile-text-action" type="button" onClick={() => { editor.begin(); editor.setActiveSection('gaming') }}>
                  {games.length ? <PencilLine size={15} /> : <Plus size={16} />} {games.length ? 'Edit games' : 'Add game'}
                </button>
              </div>
              {games.length ? <ul className="profile-games">
                {games.map(game => <li key={game.game}>
                  <ChannelLogo channel={channelForGame(channels, game.game)} />
                  <div className="profile-game-info">
                    <div className="profile-game-heading">
                      <strong>{game.game}</strong>
                      {game.experienceLevel && <span className="profile-level">{game.experienceLevel}</span>}
                    </div>
                    {game.preferredRoles?.length > 0 && <span>{game.preferredRoles.join(' \u00b7 ')}</span>}
                  </div>
                </li>)}
              </ul> : <p className="profile-empty"><Gamepad2 size={22} /> No games added yet.</p>}
            </section>}
            {section === 'Game services' && <><SteamCard token={token} /><RiotDemoCard token={token} /></>}
            {section === 'Account' && <section aria-labelledby="account-heading">
              <div className="profile-section-heading">
                <h2 id="account-heading">Account details</h2>
                <ModerationNotices notices={notices} />
              </div>
              <dl className="profile-details">
                <div><dt>Username</dt><dd>@{user.username}</dd></div>
                <div><dt>Email</dt><dd>{user.email}</dd></div>
              </dl>
              <DeleteAccount username={user.username} onDelete={handleDeleteAccount} />
            </section>}
          </div>
        </>}
      </section>
    </div>
  )
}

export default function Profile() {
  const { user, isAuthenticated } = useAuth()
  if (!isAuthenticated) return <Navigate to="/signin" replace />
  return <ProfileContent key={user.id} user={user} />
}
