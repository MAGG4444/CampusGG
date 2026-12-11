import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Inbox, MailOpen, MessageSquareWarning, Reply, Scale, ShieldAlert, X } from 'lucide-react'
import CountBadge from './CountBadge.jsx'

const noticeKey = notice => `${notice.type}-${notice.id}`

function noticeTitle({ action, type }) {
  if (action === 'remove') return type === 'post' ? 'Post removed' : 'Reply removed'
  if (type === 'user') return 'Account warning'
  return type === 'post' ? 'Warning about your post' : 'Warning about your reply'
}

function appealLabel({ appeal, action }) {
  if (appeal.status === 'pending') return 'Appeal pending'
  if (appeal.status === 'upheld') return 'Decision upheld'
  return action === 'warn' ? 'Warning withdrawn' : 'Removal overturned'
}

function NoticeDate({ value }) {
  return <time dateTime={value}>{new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</time>
}

function Appeal({ notice, draft, changeDraft, submitAppeal }) {
  const editing = Boolean(draft)
  const { reason = '', busy = false, error = '' } = draft ?? {}
  const pending = useRef(false)
  const reasonId = useId()
  const reasonField = useRef(null)
  useEffect(() => { if (editing) reasonField.current?.focus() }, [editing])

  if (notice.appeal) {
    const { reason, submittedAt, response, reviewedAt } = notice.appeal
    return <section className="notice-appeal-result" aria-label="Your appeal">
      <h3><Scale size={16} aria-hidden="true" /> {appealLabel(notice)}</h3>
      <dl>
        <dt>Your appeal <NoticeDate value={submittedAt} /></dt><dd>{reason}</dd>
        {response && <><dt>Moderator response <NoticeDate value={reviewedAt} /></dt><dd>{response}</dd></>}
      </dl>
      {notice.action === 'remove' && notice.appeal.status === 'overturned' &&
        <p>The original {notice.type} remains removed.</p>}
    </section>
  }

  async function submit(event) {
    event.preventDefault()
    if (pending.current || busy) return
    if (!reason.trim()) {
      changeDraft({ reason, error: 'Explain why the decision should be reviewed.' })
      reasonField.current?.focus()
      return
    }
    pending.current = true
    changeDraft({ reason, busy: true })
    try {
      await submitAppeal(notice, reason.trim())
      changeDraft(null)
    } catch (err) {
      changeDraft({ reason, error: err.message || 'Could not submit your appeal. Try again.' })
    } finally {
      pending.current = false
    }
  }

  if (!editing) return <button type="button" className="notice-appeal-link" onClick={() => changeDraft({ reason: '' })}>
    <Reply size={16} aria-hidden="true" /> Appeal decision
  </button>
  return <form className="notice-appeal-form" onSubmit={submit}>
    <label htmlFor={reasonId}>Why should this decision be reviewed?</label>
    {notice.action === 'remove' && <p className="notice-appeal-hint">An appeal can overturn this decision. The removed {notice.type} cannot be restored.</p>}
    <textarea id={reasonId} ref={reasonField} rows={3} maxLength={2000} required disabled={busy}
      value={reason} onChange={event => changeDraft({ reason: event.target.value })} />
    {error && <p role="alert">{error}</p>}
    <div className="notice-form-actions">
      <button type="button" className="notice-appeal-link" disabled={busy} onClick={() => changeDraft(null)}>Cancel</button>
      <button type="submit" className="notice-submit" disabled={busy}>{busy ? 'Submitting…' : 'Submit appeal'}</button>
    </div>
  </form>
}

function NoticeDetail({ notice, markRead, submitAppeal, draft, changeDraft }) {
  const { id, type, version, read } = notice
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (read) return
    const controller = new AbortController()
    let sent = false
    function acknowledge() {
      if (controller.signal.aborted || document.hidden || sent) return
      sent = true
      markRead({ id, type, version }, controller.signal).catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    }
    queueMicrotask(acknowledge)
    document.addEventListener('visibilitychange', acknowledge)
    return () => { controller.abort(); document.removeEventListener('visibilitychange', acknowledge) }
  }, [id, type, version, read, markRead, attempt])
  return <article className="notice-letter">
    <header className="notice-letter-heading">
      <h3 className="notice-title">{noticeTitle(notice)}</h3>
      {notice.postTitle && <p className="notice-subject-line">{notice.postTitle}</p>}
      <div className="notice-meta">
        <span>CampusGG Moderation</span>
        <NoticeDate value={notice.createdAt} />
      </div>
    </header>
    <p className="notice-message">{notice.message}</p>
    {failed && !read && <div className="notice-error" role="status">Could not mark this notice as read.
      <button type="button" onClick={() => { setFailed(false); setAttempt(n => n + 1) }}>Retry</button>
    </div>}
    <section className="notice-reply" aria-label="Appeal this decision">
      <Appeal notice={notice} draft={draft} changeDraft={changeDraft} submitAppeal={submitAppeal} />
    </section>
  </article>
}

function NoticeDialog({ notices, onClose, trigger }) {
  const { items, unreadCount, loading, failed, retry, markRead, submitAppeal } = notices
  const dialog = useRef(null)
  const closeButton = useRef(null)
  const lastRow = useRef(null)
  const backButton = useRef(null)
  const reader = useRef(null)
  const [selectedKey, setSelectedKey] = useState(null)
  const [drafts, setDrafts] = useState({})
  const titleId = useId()
  const readerId = useId()
  const selected = items.find(item => noticeKey(item) === selectedKey)

  useLayoutEffect(() => {
    if (selectedKey) {
      if (reader.current) reader.current.scrollTop = 0
      if (backButton.current?.getClientRects?.().length) backButton.current.focus({ preventScroll: true })
    } else if (lastRow.current?.isConnected) {
      lastRow.current.focus({ preventScroll: true })
    }
  }, [selectedKey])

  function changeDraft(next) {
    setDrafts(current => {
      const updated = { ...current }
      if (next) updated[selectedKey] = next
      else delete updated[selectedKey]
      return updated
    })
  }

  useEffect(() => {
    const element = dialog.current
    const opener = trigger.current
    element.showModal()
    closeButton.current?.focus({ preventScroll: true })
    return () => {
      if (element.open) element.close()
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [trigger])

  function trapTab(event) {
    if (event.key !== 'Tab') return
    const controls = Array.from(dialog.current.querySelectorAll('button:enabled, textarea:enabled'))
      .filter(control => control.getClientRects().length > 0)
    const first = controls[0]
    const last = controls[controls.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }
  return <dialog ref={dialog} className="notice-dialog" aria-labelledby={titleId} data-populated={items.length > 0 || undefined}
    onKeyDown={trapTab} onCancel={event => { event.preventDefault(); onClose() }}>
    <header className="notice-dialog-heading">
      <div><h2 id={titleId}>Account notices</h2>
        {items.length > 0 && <p>{unreadCount ? `${unreadCount} unread` : 'All caught up'}</p>}
      </div>
      <button type="button" ref={closeButton} className="notice-close" aria-label="Close account notices" onClick={onClose}><X size={19} /></button>
    </header>
    <div className="notice-dialog-body">
      {loading && <p className="notice-state" role="status">Loading notices…</p>}
      {failed && <div className="notice-error" role="status">Account notices could not be loaded.
        <button type="button" onClick={retry}>Retry</button>
      </div>}
      {!loading && !failed && !items.length && <div className="notice-state">
        <Inbox size={30} strokeWidth={1.5} aria-hidden="true" /><p>No account notices yet.</p>
      </div>}
      {items.length > 0 && <div className="notice-mailbox" data-reading={Boolean(selected) || undefined}>
        <section className="notice-inbox" aria-label="Inbox">
          <ul className="notice-list">{items.map(item => {
            const key = noticeKey(item)
            const Icon = item.action === 'remove' ? MessageSquareWarning : ShieldAlert
            return <li key={key}>
              <button type="button" className="notice-row" aria-current={selectedKey === key || undefined}
                aria-controls={readerId} onClick={event => { lastRow.current = event.currentTarget; setSelectedKey(key) }}>
                <span className="notice-kind"><Icon size={18} aria-hidden="true" /></span>
                <span className="notice-summary">
                  <strong>{noticeTitle(item)}{!item.read && <span className="profile-unread-dot"><span className="sr-only">Unread</span></span>}</strong>
                  {item.postTitle && <span className="notice-subject">{item.postTitle}</span>}
                  <span className="notice-meta"><NoticeDate value={item.createdAt} />{item.appeal && <span>{appealLabel(item)}</span>}</span>
                </span>
              </button>
            </li>
          })}</ul>
        </section>
        <section className="notice-reader" ref={reader} id={readerId} aria-label="Notice details">
          {selected ? <>
            <button type="button" ref={backButton} className="notice-back" aria-label="Back to inbox" onClick={() => setSelectedKey(null)}>
              <ArrowLeft size={17} aria-hidden="true" /> Inbox
            </button>
            <NoticeDetail key={`${selectedKey}-${selected.version}`} notice={selected} markRead={markRead}
              draft={drafts[selectedKey]} changeDraft={changeDraft} submitAppeal={submitAppeal} />
          </> : <div className="notice-placeholder">
            <MailOpen size={30} strokeWidth={1.5} aria-hidden="true" />
            <p>Select a notice to read.</p>
          </div>}
        </section>
      </div>}
    </div>
  </dialog>
}

export default function ModerationNotices({ notices }) {
  const trigger = useRef(null)
  const [open, setOpen] = useState(false)
  const { unreadCount } = notices
  return <>
    <button type="button" ref={trigger} className="notice-trigger" aria-haspopup="dialog"
      data-unread={unreadCount > 0 || undefined}
      aria-label={unreadCount > 0 ? `Account notices, ${unreadCount} unread` : undefined}
      onClick={() => setOpen(true)}>
      <Inbox size={16} aria-hidden="true" /> Account notices
      <CountBadge count={unreadCount} cap={99} className="notice-trigger-count" />
    </button>
    {open && <NoticeDialog notices={notices} trigger={trigger} onClose={() => setOpen(false)} />}
  </>
}
