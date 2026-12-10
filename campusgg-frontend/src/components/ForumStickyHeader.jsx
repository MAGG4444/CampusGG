import { useRef } from 'react'
import { useStickyBackground } from '../hooks/useStickyBackground.js'

export default function ForumStickyHeader({ children }) {
  const headerRef = useRef(null)
  useStickyBackground(headerRef)
  return <div className="forum-sticky-header" ref={headerRef}>{children}</div>
}
