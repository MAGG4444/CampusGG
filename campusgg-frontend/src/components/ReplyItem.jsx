import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, MessageCircle, MoreHorizontal, Pencil, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useId, useLayoutEffect } from 'react'
import { useBatchReveal } from '../hooks/useBatchReveal.js'
import { createPortal } from 'react-dom'
import ProfilePreview from './ProfilePreview.jsx'

const INITIAL_VISIBLE_REPLIES = 3
const MORE_REPLIES = 5
const REPLY_STAGGER_MS = 50
const REPLY_FADE_MS = 200

function formatTime(value) {
  const date = new Date(value)
  if (!value || Number.isNaN(date.getTime())) return ''
  const pad = number => String(number).padStart(2, '0')
  return `${date.getFullYear() === new Date().getFullYear() ? '' : `${date.getFullYear()}/`}${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function ReplyEntry({ reply, targetName, subreply, exitDelay, onReply, onEdit, onDelete, onReport, currentUserId, liked, disliked, likeReady, onLike, activeComposer, renderComposer, expansionControl, editDraft, onBeginEdit, onChangeEdit, onCancelEdit, onFinishEdit }) {
  const [menu, setMenu] = useState(false)
  const editing = Boolean(editDraft)
  const text = editDraft?.text ?? reply.content
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const [error, setError] = useState('')
  const editorRef = useRef(null)
  const editorId = `edit-reply-${reply.id}`
  const menuRef = useRef(null)
  const popupRef = useRef(null)
  const owner = Boolean(currentUserId && currentUserId === reply.authorId)
  useLayoutEffect(() => {
    const field = editorRef.current
    if (!field) return
    field.style.height = 'auto'
    field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`
  }, [editing, text])
  useEffect(() => {
    if (!menu) return
    const outside = event => { if (!menuRef.current?.contains(event.target) && !popupRef.current?.contains(event.target)) setMenu(false) }
    const escape = event => { if (event.key === 'Escape') { setMenu(false); menuRef.current?.querySelector('button')?.focus() } }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [menu])
  useLayoutEffect(() => {
    if (!menu) return undefined
    const position = () => {
      const anchor = menuRef.current?.querySelector('button')
      const popup = popupRef.current
      if (!anchor || !popup) return
      const rect = anchor.getBoundingClientRect()
      const width = popup.offsetWidth
      const height = popup.offsetHeight
      popup.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`
      popup.style.top = `${Math.max(8, rect.bottom + 4 + height <= window.innerHeight - 8 ? rect.bottom + 4 : rect.top - height - 4)}px`
    }
    position()
    window.addEventListener('scroll', position, true)
    window.addEventListener('resize', position)
    return () => { window.removeEventListener('scroll', position, true); window.removeEventListener('resize', position) }
  }, [menu])
  async function perform(action) {
    if (pending.current) return
    pending.current = true; setBusy(true); setError('')
    try { await action() } catch (err) { setError(err.message || 'Unable to update reply.') } finally { pending.current = false; setBusy(false) }
  }
  const context = event => { if (!reply.deletedAt && !editing && subreply && !window.getSelection()?.toString()) { event.preventDefault(); setMenu(true) } }
  return <article id={`reply-${reply.id}`} tabIndex={-1} style={subreply ? { '--exit-delay': exitDelay + 'ms' } : undefined} data-reveal-id={subreply ? reply.id : undefined} className={subreply ? 'subreply' : 'main-reply'} onContextMenu={context}>
    <div className="reply-meta"><span className="post-author-line">
      {!reply.deletedAt && reply.authorId && <ProfilePreview person={{ id: reply.authorId, name: reply.author, profilePictureVersion: reply.authorPictureVersion }} />}
      <span>{reply.author}{subreply && targetName && <> replied to {targetName}</>}</span>
    </span>
      {!reply.deletedAt && !subreply && <button className="reply-like" type="button" aria-label={liked ? 'Unlike reply' : 'Like reply'} aria-pressed={liked} disabled={busy || !likeReady} onClick={() => perform(() => onLike(reply))}><ThumbsUp size={16} aria-hidden="true" /> {Number(reply.likeCount) || 0}</button>}
    </div>
    {reply.deletedAt ? <p className="reply-deleted-content">This reply has been deleted.</p> : editing ? <form className="reply-edit" onSubmit={event => { event.preventDefault(); if (text.trim()) void perform(async () => { await onEdit(reply, text.trim()); onFinishEdit(reply.id) }) }}>
      <label htmlFor={editorId}><Pencil size={15} aria-hidden="true" />Edit reply</label>
      <textarea id={editorId} ref={editorRef} autoFocus readOnly={busy} rows={2} value={text} maxLength={2000}
        aria-describedby={error ? `${editorId}-error` : undefined}
        onChange={event => onChangeEdit(reply.id, event.target.value)} />
      {error && <p id={`${editorId}-error`} className="field-error" role="alert">{error}</p>}
      <div className="reply-edit-actions">
        <button className="reply-target-cancel" type="button" disabled={busy}
          onClick={() => { setError(''); onCancelEdit(reply.id) }}>Cancel</button>
        <button className="reply-submit-button" type="submit" disabled={busy || !text.trim()}>
          {busy ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </form> : <p className="reply-content">{reply.content}{subreply && reply.createdAt && <> <time dateTime={reply.createdAt} title={new Date(reply.createdAt).toLocaleString()}>{formatTime(reply.createdAt)}</time></>}</p>}
    {!editing && error && <p role="alert">{error}</p>}
    {!reply.deletedAt && !editing && <div className="reply-actions"><button type="button" onClick={() => onReply(reply)}><MessageCircle size={15} aria-hidden="true" /> Reply</button>
      <button className="reply-dislike" type="button" aria-label={disliked ? 'Remove reply dislike' : 'Dislike reply'}
        aria-pressed={disliked} disabled={busy || !likeReady} onClick={() => perform(() => onLike(reply, 'dislike'))}>
        <ThumbsDown size={16} aria-hidden="true" /><span>{Number(reply.dislikeCount) || 0}</span>
      </button>
      <div className="reply-menu" ref={menuRef}><button type="button" aria-label={`More actions for ${reply.author}'s reply`} aria-expanded={menu} onClick={() => setMenu(!menu)}><MoreHorizontal size={18} aria-hidden="true" /></button>
        {menu && createPortal(<div ref={popupRef} className="post-more-options reply-menu-popup" role="group" aria-label="Reply actions"><button type="button" onClick={() => { onReport(reply, menuRef.current?.querySelector('button')); setMenu(false) }}>Report</button>{owner && <><button type="button" onClick={() => { setMenu(false); onBeginEdit(reply) }}>Edit</button><button type="button" disabled={busy} onClick={() => { onDelete(reply, menuRef.current?.querySelector('button')); setMenu(false) }}>Delete</button></>}</div>, document.body)}
      </div>
      {expansionControl}
    </div>}
    {reply.deletedAt && expansionControl && <div className="reply-actions">{expansionControl}</div>}
    {!reply.deletedAt && !editing && activeComposer && renderComposer(reply)}
  </article>
}

function ReplyItem({ reply, replies, onReply, onEdit, onDelete, onReport, currentUserId, liked, dislikedIds = [], likeReady, onLike, replyTarget, renderComposer, newReplyId, linkedReplyId, replyLinkKey, editDrafts = {}, onBeginEdit, onChangeEdit, onCancelEdit, onFinishEdit }) {
  const [visibleCount, setVisibleCount] = useState(0)
  const [dismissed, setDismissed] = useState(null)
  const childrenRef = useBatchReveal({ replayOnRemount: true })
  const childrenId = useId()
  const threadRef = useRef(null)
  const expansionRef = useRef(null)
  const [closing, setClosing] = useState(false)
  const byId = new Map(replies.map(item => [item.id, item]))
  const descendants = replies.filter(item => {
    const seen = new Set([item.id])
    let parent = item.parentReplyId
    while (parent && !seen.has(parent)) {
      if (parent === reply.id) return true
      seen.add(parent)
      parent = byId.get(parent)?.parentReplyId
    }
    return false
  }).sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0) || a.id.localeCompare(b.id))
  const requestedIndex = descendants.findLastIndex(({ id }) =>
    (id === newReplyId && newReplyId !== dismissed?.newReplyId)
    || (id === linkedReplyId && replyLinkKey !== dismissed?.replyLinkKey)
  )
  const shownCount = Math.min(descendants.length, Math.max(visibleCount, requestedIndex + 1))
  const isExpanded = shownCount > 0 && !closing
  const exitDuration = REPLY_FADE_MS + Math.max(0, shownCount - 1) * REPLY_STAGGER_MS

  const finishCollapse = useCallback(() => {
    setVisibleCount(0)
    setDismissed({ newReplyId, replyLinkKey })
    setClosing(false)
  }, [newReplyId, replyLinkKey])

  function collapse() {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const toggle = expansionRef.current
    const bounds = toggle?.getBoundingClientRect?.()
    toggle?.focus({ preventScroll: true })
    // Bring the persistent control into view before the replies give up their height.
    if (!bounds || bounds.top < (document.querySelector?.('.reply-heading')?.getBoundingClientRect().bottom ?? 0) || bounds.bottom > window.innerHeight) {
      threadRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
    }
    if (reduced || !childrenRef.current) finishCollapse()
    else setClosing(true)
  }

  function toggleReplies() {
    if (closing) setClosing(false)
    else if (isExpanded) collapse()
    else setVisibleCount(Math.min(INITIAL_VISIBLE_REPLIES, descendants.length))
  }

  useEffect(() => {
    if (!closing) return
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    preference.addEventListener('change', finishCollapse)
    // A hidden tab or interrupted layout can suppress transitionend.
    const timer = setTimeout(finishCollapse, exitDuration + 200)
    return () => {
      clearTimeout(timer)
      preference.removeEventListener('change', finishCollapse)
    }
  }, [closing, exitDuration, finishCollapse])
  const common = { likeReady, onLike, onReply, onEdit, onDelete, onReport, currentUserId, renderComposer, onBeginEdit, onChangeEdit, onCancelEdit, onFinishEdit }
  const expansionControl = descendants.length > 0 && <button ref={expansionRef} className="reply-collapse-button" type="button" aria-label={closing ? 'Expand replies' : isExpanded ? 'Collapse replies' : undefined} aria-expanded={isExpanded} aria-controls={childrenId} onClick={toggleReplies}>{isExpanded ? <ChevronUp size={16} aria-hidden="true" /> : <>{!closing && <span>Show all {descendants.length} replies</span>}<ChevronDown size={16} aria-hidden="true" /></>}</button>
  return <div className="reply-thread" ref={threadRef}>
    <ReplyEntry {...common} editDraft={editDrafts[reply.id]} reply={reply} liked={liked} disliked={dislikedIds.includes(reply.id)} activeComposer={replyTarget?.id === reply.id} expansionControl={expansionControl} />
    {descendants.length > 0 && <div className="reply-children-frame" data-closing={closing}
      style={{ '--exit-duration': exitDuration + 'ms' }}
      onTransitionEnd={event => {
        if (closing && event.target === event.currentTarget && event.propertyName === 'grid-template-rows') finishCollapse()
      }}>
      <div className="reply-children" ref={childrenRef} id={childrenId} hidden={!shownCount} inert={closing}>{shownCount > 0 && <>
      {descendants.slice(0, shownCount).map((item, index) => <ReplyEntry exitDelay={(shownCount - 1 - index) * REPLY_STAGGER_MS} {...common} key={item.id} editDraft={editDrafts[item.id]} reply={item} disliked={dislikedIds.includes(item.id)} subreply targetName={byId.get(item.parentReplyId)?.deletedAt ? 'deleted reply' : byId.get(item.parentReplyId)?.author} activeComposer={replyTarget?.id === item.id} />)}
      <div className="reply-pagination">
        {shownCount < descendants.length && <button type="button" className="reply-collapse-button" aria-controls={childrenId} aria-expanded="true" onClick={() => setVisibleCount(Math.min(shownCount + MORE_REPLIES, descendants.length))}><span>Show 5 more replies</span><ChevronDown size={16} aria-hidden="true" /></button>}
        <button type="button" className="reply-collapse-button" aria-label="Collapse replies" aria-controls={childrenId} aria-expanded="true" onClick={collapse}><ChevronUp size={16} aria-hidden="true" /></button>
      </div>
    </>}</div></div>}
  </div>
}
export default ReplyItem
