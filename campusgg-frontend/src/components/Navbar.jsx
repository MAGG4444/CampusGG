import campusLogo from '../assets/campusgg_logo.svg'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  LogIn,
  MailCheck,
  MessageCircle,
  MessageSquareText,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { useAuth } from '../context/useAuth.js'
import { useChat } from '../context/chatContext.js'
import { useForumChannels } from '../context/forumChannelsContext.js'
import ChannelLogo from './ChannelLogo.jsx'
import ForumNotificationInbox from './ForumNotificationInbox.jsx'
import FriendRequestBadge from './FriendRequestBadge.jsx'
import './Navbar.css'

const PENDING_EMAIL_KEY = 'campusgg-pending-email'

const navItems = [
  { to: '/lobby', label: 'Lobby', icon: UsersRound },
  { to: '/forum', label: 'Forum', icon: MessageSquareText },
  { to: '/chat', label: 'Friends', icon: MessageCircle },
]

function Navbar({ headerRef }) {
  const [word, setWord] = useState('CampusGG')
  const frame = useRef(0)
  const scramble = useCallback(() => {
    cancelAnimationFrame(frame.current)
    const name = 'CampusGG'
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&'
    const start = performance.now()
    function tick(now) {
      const locked = Math.floor((now - start) / 70)
      if (locked >= name.length || matchMedia('(prefers-reduced-motion: reduce)').matches) { setWord(name); return }
      setWord(name.slice(0, locked) + Array.from({ length: name.length - locked }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join(''))
      frame.current = requestAnimationFrame(tick)
    }
    tick(start)
  }, [])
  useEffect(() => {
    if (typeof requestAnimationFrame !== 'function') return
    scramble()
    return () => cancelAnimationFrame(frame.current)
  }, [scramble])
  const { isAuthenticated, token } = useAuth()
  const { connections } = useChat() ?? {}
  const { channels, error, retry } = useForumChannels()
  const { pathname, key: locationKey } = useLocation()
  const [menu, setMenu] = useState(null)
  const forumRef = useRef(null)
  if (menu && menu.locationKey !== locationKey) setMenu(null)
  const forumOpen = menu?.name === 'forum'

  function openMenu(name) {
    setMenu({ name, locationKey })
  }

  function closeMenu(name) {
    setMenu(current => current?.name === name ? null : current)
  }

  useEffect(() => {
    if (!forumOpen) return
    function dismissOutside(event) {
      if (!forumRef.current?.contains(event.target)) closeMenu('forum')
    }
    function dismissOnEscape(event) {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      closeMenu('forum')
      if (forumRef.current?.contains(document.activeElement)) {
        event.preventDefault()
        forumRef.current.querySelector('a')?.focus()
      }
    }
    document.addEventListener('pointerdown', dismissOutside)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [forumOpen])

  const incomingCount = isAuthenticated && !/^\/chat\/?$/.test(pathname)
    ? connections?.incoming.length ?? 0
    : 0

  const hasPendingVerification =
    !isAuthenticated && Boolean(sessionStorage.getItem(PENDING_EMAIL_KEY))

  const authItem = isAuthenticated
    ? { to: '/profile', label: 'Profile', variant: 'login', icon: UserRound }
    : { to: '/signin', label: 'Sign In', variant: 'login', icon: LogIn }

  const visibleItems = [
    ...navItems,
    ...(hasPendingVerification
      ? [{ to: '/verify-email', label: 'Verify Email', icon: MailCheck }]
      : []),
    authItem,
  ]

  return (
    <header className="topbar" ref={headerRef}>
      <div className="topbar-inner">
        <Link className="brand" onPointerEnter={scramble} to="/" aria-label="CampusGG home">
          <span className="brand-mark" aria-hidden="true">
            <img src={campusLogo} alt="" />
          </span>
          <span className="brand-word" aria-hidden="true">{Array.from('CampusGG', (letter, i) =>
            <i key={i} className="brand-letter" data-final={i >= 6}>{letter}<b>{word[i]}</b></i>)}</span>
        </Link>
        <nav className="nav" aria-label="Primary navigation">
          {isAuthenticated && token && <ForumNotificationInbox key={token} token={token}
            open={menu?.name === 'notifications'}
            onOpenChange={open => open ? openMenu('notifications') : closeMenu('notifications')} />}
          {visibleItems.map((item) => {
            const Icon = item.icon
            if (item.to === '/forum') return (
              <div ref={forumRef} className={`nav-forum ${forumOpen ? 'is-open' : ''}`} key={item.to}
                onPointerEnter={event => { if (event.pointerType !== 'touch') openMenu('forum') }}
                onPointerLeave={event => { if (event.pointerType !== 'touch') closeMenu('forum') }}
                onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) closeMenu('forum') }}>
                <NavLink className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`} to="/forum"
                  aria-controls="nav-forum-channels" aria-expanded={forumOpen} aria-keyshortcuts="ArrowDown"
                  title="Forum (press Down Arrow for game channels)" onClick={() => closeMenu('forum')}
                  onKeyDown={event => {
                    if (event.key !== 'ArrowDown') return
                    event.preventDefault()
                    openMenu('forum')
                    const region = event.currentTarget.parentElement
                    requestAnimationFrame(() => region.querySelector('.nav-forum-menu.is-open :is(a, button)')?.focus())
                  }}><Icon size={17} aria-hidden="true" />Forum</NavLink>
                <div className={`nav-forum-menu ${forumOpen ? 'is-open' : ''}`} id="nav-forum-channels" aria-label="Game channels" aria-hidden={!forumOpen} inert={!forumOpen}>
                  {error ? <p role="alert">{error} <button type="button" onClick={retry}>Retry</button></p> : !channels ? <p role="status">Loading channels...</p> : channels.length === 0 ? <p>No channels available.</p> : channels.map((channel) => <Link key={channel.id} to={`/forum/channel/${channel.slug}`} onClick={() => closeMenu('forum')}><ChannelLogo channel={channel} small />{channel.name}</Link>)}
                </div>
              </div>
            )
            return (
              <NavLink
                key={item.to}
                aria-label={item.to === '/chat' && incomingCount
                  ? `Friends, ${incomingCount} pending friend ${incomingCount === 1 ? 'request' : 'requests'}`
                  : undefined}
                className={({ isActive }) =>
                  [
                    'nav-link',
                    isActive ? 'nav-link-active' : '',
                    item.variant === 'login' ? 'login-button' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')
                }
                to={item.to}
              >
                {item.to === '/chat' ? <span className="friends-nav-icon" aria-hidden="true">
                  <Icon size={17} strokeWidth={2} />
                  <FriendRequestBadge count={incomingCount} />
                </span> : <Icon size={17} strokeWidth={2} aria-hidden="true" />}
                {item.label}
              </NavLink>
            )
          })}
        </nav>
      </div>
    </header>
  )
}

export default Navbar
