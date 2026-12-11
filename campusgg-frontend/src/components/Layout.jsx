import { useLayoutEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useMatches } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { canShowConnectionSidebar } from '../utils/connectionSidebar.js'
import ConnectionSidebar from './ConnectionSidebar.jsx'
import Navbar from './Navbar.jsx'
import VersionLabel from './VersionLabel.jsx'
import ChatProvider from '../context/ChatProvider.jsx'
import LobbyInvitationNotifications from './LobbyInvitationNotifications.jsx'
import ForumChannelsProvider from '../context/ForumChannelsProvider.jsx'

const mainNavPages = new Set(['/lobby', '/forum', '/chat'])

function Layout() {
  const { isAuthenticated, user } = useAuth()
  const { pathname } = useLocation()
  const detail = useMatches().some(match => match.id === 'lobby-detail' || match.id === 'post-detail')
  useLayoutEffect(() => {
    if (detail) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [detail, pathname])
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const mainRef = useRef(null)
  const previousPath = useRef(pathname)
  useLayoutEffect(() => {
    const from = previousPath.current
    previousPath.current = pathname
    if (from === pathname || !mainNavPages.has(from) || !mainNavPages.has(pathname) ||
        mainRef.current.querySelector(':scope > .page-enter') ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const animation = mainRef.current.animate([
      { opacity: 0 }, { opacity: 1 },
    ], { duration: 200, easing: 'ease-out' })
    return () => animation.cancel()
  }, [pathname])
  const headerRef = useRef(null)
  const workspaceRef = useRef(null)
  const showConnectionSidebar = canShowConnectionSidebar(
    isAuthenticated,
    pathname,
  )

  useLayoutEffect(() => {
    const header = headerRef.current
    const workspace = workspaceRef.current
    if (!header || !workspace) return undefined
    let frame = 0
    const update = () => {
      frame = 0
      const { bottom: headerBottom, height } = header.getBoundingClientRect()
      const bottom = Math.max(0, Math.min(window.innerHeight, headerBottom))
      workspace.style.setProperty('--connection-sidebar-top', `${bottom}px`)
      workspace.style.setProperty('--topbar-height', `${height}px`)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    const observer = new ResizeObserver(schedule)
    observer.observe(header)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      observer.disconnect()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [user?.id])

  return (
    <ForumChannelsProvider><ChatProvider onOpenSidebar={() => setIsSidebarOpen(true)} key={user?.id ?? 'guest'}><div className={`app-shell${pathname === '/chat' ? ' app-shell-chat' : ''}`}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <svg className="ink-definitions" aria-hidden="true" focusable="false"><defs>
        <filter id="ink-edge" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="3" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="40" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <mask id="ink-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
          <g filter="url(#ink-edge)"><rect className="ink-front" width="100%" height="100%" fill="white" /></g>
        </mask>
      </defs></svg>
      <Navbar headerRef={headerRef} />
      <LobbyInvitationNotifications key={user?.id ?? 'guest'} />
      <div className={`app-workspace ${
        showConnectionSidebar && isSidebarOpen
          ? 'app-workspace-sidebar-open'
          : ''
      }`} ref={workspaceRef}>
        <main ref={mainRef} tabIndex={-1} className="app-main" id="main-content">
          <Outlet />
        </main>
        {showConnectionSidebar ? (
          <ConnectionSidebar
            isOpen={isSidebarOpen}
            onToggle={() => setIsSidebarOpen((open) => !open)}
          />
        ) : null}
      </div>
      <footer className="app-footer">
        <VersionLabel />
      </footer>
    </div></ChatProvider></ForumChannelsProvider>
  )
}

export default Layout
