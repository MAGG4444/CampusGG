import { Bell, Bookmark, Inbox, MessageCircle, ThumbsUp } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useForumInbox } from '../hooks/useForumInbox.js'
import { forumActivityText, forumNotificationTarget } from '../utils/forumNotificationPresentation.js'
import CountBadge from './CountBadge.jsx'
import './ForumNotificationInbox.css'

const unreadRefreshMs = 30_000

const categories = [
  { id: 'likes', label: 'Likes', icon: ThumbsUp, empty: 'No likes yet.' },
  { id: 'replies', label: 'Replies', icon: MessageCircle, empty: 'No replies yet.' },
  { id: 'follows', label: 'Follows', icon: Bookmark, empty: 'No post follows yet.' },
]

export default function ForumNotificationInbox({ token, open, onOpenChange }) {
  const [category, setCategory] = useState(categories[0])
  const triggerRef = useRef(null)
  const panelRef = useRef(null)
  const panelId = useId()
  const {
    page, unreadCount, unreadByCategory, loading, error, markingAll,
    markAllRead, openNotification, refresh, refreshWhenIdle, loadMore,
  } = useForumInbox(token, category.id)

  function positionPanel() {
    const anchor = triggerRef.current?.getBoundingClientRect()
    const panel = panelRef.current
    if (!anchor || !panel) return
    panel.style.setProperty('--inbox-top', `${Math.max(8, anchor.bottom + 8)}px`)
    panel.style.setProperty('--inbox-anchor', `${anchor.left}px`)
  }

  useEffect(() => {
    window.addEventListener('resize', positionPanel)
    return () => window.removeEventListener('resize', positionPanel)
  }, [])

  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!open && panel?.matches(':popover-open')) panel.hidePopover()
  }, [open])

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden && !panelRef.current?.matches(':popover-open')) refreshWhenIdle()
    }, unreadRefreshMs)
    return () => window.clearInterval(timer)
  }, [refreshWhenIdle])

  function handleBeforeToggle(event) {
    const opening = event.newState === 'open'
    onOpenChange(opening)
    if (opening) {
      positionPanel()
      void refresh()
    }
  }

  return (
    <>
      <button ref={triggerRef} className="nav-link notification-inbox-trigger" type="button"
        data-unread={unreadCount > 0}
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        title="Notifications" popoverTarget={panelId} aria-controls={panelId} aria-expanded={open}>
        <Bell size={18} aria-hidden="true" />
        <CountBadge count={unreadCount} cap={99} className="notification-inbox-badge" />
      </button>
      <section ref={panelRef} id={panelId} className="notification-inbox" popover="auto" onBeforeToggle={handleBeforeToggle}
        aria-labelledby={`${panelId}-heading`}>
        <div className="notification-inbox-header">
          <h2 id={`${panelId}-heading`}>Notifications</h2>
          {unreadCount > 0 && (
            <button className="notification-inbox-action" type="button" disabled={markingAll}
              onClick={markAllRead}>{markingAll ? 'Marking as read…' : 'Mark all as read'}</button>
          )}
        </div>
        <div className="notification-inbox-categories" role="group" aria-label="Notification categories">
          {categories.map(item => (
            <button key={item.id} type="button" aria-pressed={category.id === item.id} onClick={() => setCategory(item)}>
              <item.icon size={15} aria-hidden="true" /> {item.label}
              {unreadByCategory[item.id] > 0 && <span className="notification-inbox-tab-count">{unreadByCategory[item.id] > 99 ? '99+' : unreadByCategory[item.id]}<span className="sr-only"> unread</span></span>}
            </button>
          ))}
        </div>
        <div className="notification-inbox-scroll" aria-label={category.label}>
          {error && <div className="notification-inbox-feedback" role="alert">
            <p>{error}</p>
            <button className="notification-inbox-action" type="button" onClick={refresh} disabled={loading}>Try again</button>
          </div>}
          {!page && !error && <p className="notification-inbox-empty" role="status">Loading notifications…</p>}
          {page?.items.length === 0 && !loading && !error && (
            <p className="notification-inbox-empty"><Inbox size={20} aria-hidden="true" /> {category.empty}</p>
          )}
          {page?.items.length > 0 && (
            <ul className="notification-inbox-list" aria-busy={loading}>
              {page.items.map(item => {
                const Icon = category.icon
                return (
                  <li key={item.id}>
                    <Link className="notification-inbox-item" data-unread={!item.readAt} to={forumNotificationTarget(item)}
                      onClick={() => { openNotification(item); panelRef.current.hidePopover() }}>
                      <span className="notification-inbox-icon"><Icon size={17} aria-hidden="true" /></span>
                      <span className="notification-inbox-copy">
                        <span><strong>{item.actorName}</strong> {forumActivityText[item.kind]}</span>
                        <span className="notification-inbox-post">{item.postTitle}</span>
                        {item.replyPreview && <span className="notification-inbox-preview">{item.replyPreview}</span>}
                        <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
                      </span>
                      {!item.readAt && <span className="notification-inbox-unread"><span className="sr-only">Unread</span></span>}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          {page?.nextCursor && (
            <button className="notification-inbox-action notification-inbox-more" type="button" disabled={loading}
              onClick={loadMore}>{loading ? 'Loading…' : 'Load older notifications'}</button>
          )}
        </div>
      </section>
    </>
  )
}
