import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, FileText, Filter, Flag, MessageSquare, Scale, UserRound } from 'lucide-react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { request } from '../api/request.js'
import ForumSelect from '../components/ForumSelect.jsx'
import { useAuth } from '../context/useAuth.js'
import { forumNotificationTarget } from '../utils/forumNotificationPresentation.js'
import { onPageReturn } from '../utils/onPageReturn.js'
import AppealDetail from './AppealDetail.jsx'
import './AdminReports.css'

const types = [
  { value: 'all', label: 'All types', icon: <Filter size={16} /> },
  { value: 'user', label: 'User', icon: <UserRound size={16} /> },
  { value: 'post', label: 'Post', icon: <FileText size={16} /> },
  { value: 'reply', label: 'Reply', icon: <MessageSquare size={16} /> },
]
const statuses = ['pending', 'resolved', 'dismissed']
const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1)
const queueKey = report => `${report.type}:${report.id}`
const reportReason = report => report.reason === 'other' && report.customReason ? report.customReason : capitalize(report.reason)
const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

function appealOutcome(report) {
  if (report.appealStatus === 'pending') return 'Under appeal'
  if (report.appealStatus === 'upheld') return 'Decision upheld on appeal'
  if (report.appealStatus === 'overturned') return report.action === 'warn' ? 'Warning withdrawn on appeal' : 'Removal overturned on appeal'
  return null
}

function reviewActions(report) {
  const player = report.targetName ? `@${report.targetName}` : 'the reported player'
  return [
    ...(report.canWarn ? [{ value: 'warn', label: 'Warn player', button: 'Send warning', feedback: 'Warning sent.', description: `Send a private warning to ${player}.` }] : []),
    ...(report.canRemove && report.type !== 'user' ? [{
      value: 'remove', label: `Remove ${report.type}`, button: `Remove ${report.type} and notify player`,
      feedback: `${capitalize(report.type)} removed. The player has been notified.`,
      description: report.type === 'post' ? 'Remove the entire post, including its replies.' : 'Remove this reply and keep its nested replies.',
    }] : []),
    { value: 'dismiss', label: 'Dismiss report', button: 'Dismiss report', feedback: 'Report dismissed.', description: 'Close the report without taking action.' },
  ]
}

function ReportDetail({ report, onReviewed, onDenied }) {
  const [action, setAction] = useState('')
  const [note, setNote] = useState('')
  const [message, setMessage] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { token } = useAuth()
  const operation = useRef(null)
  const title = useRef(null)
  useEffect(() => {
    title.current?.focus({ preventScroll: true })
    return () => operation.current?.abort()
  }, [])

  const choices = reviewActions(report)
  const choice = choices.find(item => item.value === action)
  const isRemoval = action === 'remove'
  const notifiesPlayer = action === 'warn' || isRemoval

  async function submit(event) {
    event.preventDefault()
    if (operation.current || !choice || (isRemoval && !confirmed)) return
    if (!note.trim()) { setError('Enter an internal note.'); return }
    if (notifiesPlayer && !message.trim()) { setError('Enter a message for the player.'); return }
    const controller = new AbortController()
    operation.current = controller
    setSaving(true)
    setError('')
    try {
      await request(`/admin/reports/${report.type}/${encodeURIComponent(report.id)}`, {
        method: 'PATCH', token, signal: controller.signal,
        body: JSON.stringify({ action, note: note.trim(), ...(notifiesPlayer && { message: message.trim() }) }),
      })
      if (!controller.signal.aborted) onReviewed(choice.feedback)
    } catch (err) {
      if (controller.signal.aborted) return
      if (err.status === 401 || err.status === 403) onDenied()
      else if (err.status === 409 || err.status === 404) onReviewed(err.message || 'This report has changed. The queue has been refreshed.')
      else setError(err.message || 'Could not save the decision.')
    } finally {
      operation.current = null
      if (!controller.signal.aborted) setSaving(false)
    }
  }

  const link = report.action !== 'remove' && report.postId && forumNotificationTarget({ postId: report.postId, replyId: report.type === 'reply' ? report.targetId : null })
  const outcome = report.action === 'warn' ? 'Warning sent' : report.action === 'remove' ? `${capitalize(report.type)} removed` : capitalize(report.status)
  return <section className="moderation-detail" id="moderation-detail" aria-labelledby="moderation-detail-title">
    <h2 ref={title} id="moderation-detail-title" tabIndex={-1}>{capitalize(report.type)} report</h2>
    <dl className="moderation-facts">
      <div><dt>Reason</dt><dd>{reportReason(report)}</dd></div>
      <div><dt>Reported by</dt><dd>{report.reporterUsername ? `@${report.reporterUsername}` : 'Unavailable'}</dd></div>
      <div><dt>Submitted</dt><dd><time dateTime={report.createdAt}>{new Date(report.createdAt).toLocaleString()}</time></dd></div>
      {report.details && <div><dt>Additional details</dt><dd>{report.details}</dd></div>}
    </dl>
    <section className="moderation-context">
      <h3>{report.type === 'user' ? 'Reported profile' : 'Reported content'}</h3>
      {report.targetName && <p className="moderation-handle">@{report.targetName}</p>}
      {report.postTitle && <strong>{report.postTitle}</strong>}
      {report.parentContent && <blockquote><span>Parent reply</span>{report.parentContent}</blockquote>}
      <p className="moderation-body-text">{report.content || (report.type === 'user' ? 'No bio available.' : 'No text available.')}</p>
      {link && <Link to={link} className="moderation-text-link">Open {report.type} <ArrowUpRight size={16} /></Link>}
    </section>
    {report.status === 'pending' ? <form className="moderation-decision" onSubmit={submit}>
      <fieldset className="moderation-choices" disabled={saving}>
        <legend>Choose an outcome</legend>
        {choices.map(item => <label key={item.value} className="moderation-choice">
          <input type="radio" name="moderation-action" value={item.value} checked={action === item.value}
            onChange={() => { setAction(item.value); setConfirmed(false); setError('') }} />
          <span><strong>{item.label}</strong><small>{item.description}</small></span>
        </label>)}
      </fieldset>
      {choice && <>
        <label htmlFor="moderation-note">Internal note</label>
        <textarea id="moderation-note" value={note} onChange={event => setNote(event.target.value)}
          required maxLength={2000} rows={2} disabled={saving} placeholder="Explain your decision to other reviewers" />
        {notifiesPlayer && <>
          <label htmlFor="moderation-message">Private message to {report.targetName ? `@${report.targetName}` : 'the player'}</label>
          <textarea id="moderation-message" value={message} onChange={event => setMessage(event.target.value)}
            required maxLength={2000} rows={3} disabled={saving} placeholder="Explain what happened and why" />
        </>}
        {isRemoval && <label className="moderation-confirm">
          <input type="checkbox" checked={confirmed} required disabled={saving} onChange={event => setConfirmed(event.target.checked)} />
          <span>{report.type === 'post' ? 'I confirm removal of this post and all its replies.' : 'I confirm removal of this reply.'}</span>
        </label>}
        <div className="moderation-decision-actions">
          <button type="submit" className={isRemoval ? 'moderation-destructive' : 'moderation-primary'}
            disabled={saving || (isRemoval && !confirmed)}>{saving ? 'Saving…' : choice.button}</button>
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
    </form> : <section className="moderation-context">
      <h3>{outcome}{report.reviewerUsername && ` by @${report.reviewerUsername}`}</h3>
      {report.reviewedAt && <time dateTime={report.reviewedAt}>{new Date(report.reviewedAt).toLocaleString()}</time>}
      <dl className="moderation-facts">
        <div><dt>Internal note</dt><dd>{report.reviewNote}</dd></div>
        {report.message && <div><dt>Message to player</dt><dd>{report.message}</dd></div>}
        {report.appealStatus && <div><dt>Appeal</dt><dd>{appealOutcome(report)}</dd></div>}
      </dl>
    </section>}
  </section>
}

function QueuePage({ queue, status, type, page, onPage, onDenied, announce }) {
  const { token } = useAuth()
  const appeals = queue === 'appeals'
  const recordLabel = appeals ? 'appeal' : 'report'
  const Detail = appeals ? AppealDetail : ReportDetail
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let current
    async function load() {
      current?.abort()
      const controller = new AbortController()
      current = controller
      const params = new URLSearchParams({ status, page })
      if (type !== 'all') params.set('type', type)
      try {
        const data = await request(`/admin/${queue}?${params}`, { token, signal: controller.signal, cache: 'no-store' })
        if (controller.signal.aborted) return
        const lastPage = Math.max(1, Math.ceil(data.total / data.pageSize))
        if (page > lastPage) { onPage(lastPage); return }
        setResult(data)
        setError('')
      } catch (err) {
        if (controller.signal.aborted) return
        if (err.status === 401 || err.status === 403) { setResult(null); onDenied(); return }
        setError(err.message || `Could not load ${queue}.`)
      }
    }
    void load()
    const stop = onPageReturn(load)
    return () => { current?.abort(); stop?.() }
  }, [token, queue, status, type, page, revision, onPage, onDenied])

  const report = result?.items.find(item => queueKey(item) === selected)
  function reviewed(message) {
    announce(message)
    setSelected('')
    setResult(null)
    setRevision(v => v + 1)
  }
  const pages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1
  return <>
    {error && <p role="alert" className="moderation-error">{error} <button type="button" onClick={() => setRevision(v => v + 1)}>Retry</button></p>}
    {!result ? !error && <p role="status">Loading {queue}…</p> : !result.items.length ? <p className="moderation-empty" role="status">No {status} {type === 'all' ? '' : `${type} `}{queue}.</p>
      : <div className="moderation-workspace">
        <section className="moderation-list" aria-label={appeals ? 'Appeal queue' : 'Report queue'}>
          <p className="moderation-count">{result.total} {result.total === 1 ? recordLabel : queue}</p>
          <ul>{result.items.map(item => {
            const kind = types.find(option => option.value === item.type)
            const submittedAt = appeals ? item.appeal.submittedAt : item.createdAt
            return <li key={queueKey(item)}><button type="button" className="moderation-row" aria-current={selected === queueKey(item) || undefined}
              aria-controls={selected === queueKey(item) ? 'moderation-detail' : undefined}
              onClick={() => setSelected(queueKey(item))}>
              <span className="moderation-kind">{kind.icon}{kind.label}</span>
              <time dateTime={submittedAt}>{shortDate.format(new Date(submittedAt))}</time>
              <strong>{appeals ? item.appeal.reason : reportReason(item)}</strong>
              <span className="moderation-preview">{item.postTitle || (item.targetName ? `@${item.targetName}` : 'Unavailable')}</span>
              {!appeals && item.appealStatus && <span className="moderation-appeal-tag">{appealOutcome(item)}</span>}
            </button></li>
          })}</ul>
          {pages > 1 && <nav aria-label={appeals ? 'Appeal pages' : 'Report pages'} className="moderation-pages">
            <button type="button" aria-label="Previous page" disabled={page === 1} onClick={() => onPage(page - 1)}><ChevronLeft size={18} /></button>
            <span>Page {page} of {pages}</span>
            <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)}><ChevronRight size={18} /></button>
          </nav>}
        </section>
        {report ? <Detail key={queueKey(report)} report={report} onReviewed={reviewed} onDenied={onDenied} />
          : <p className="moderation-select-prompt">Select {appeals ? 'an appeal' : 'a report'} to review.</p>}
      </div>}
  </>
}

function ReportsWorkspace({ onDenied }) {
  const [queue, setQueue] = useState('reports')
  const [status, setStatus] = useState('pending')
  const [type, setType] = useState('all')
  const [page, setPage] = useState(1)
  const [notice, setNotice] = useState('')

  function changeQueue(next) {
    if (next === queue) return
    setQueue(next)
    setStatus('pending')
    setType('all')
    setPage(1)
    setNotice('')
  }
  return <div className="moderation-page">
    <header className="moderation-heading">
      <Link to="/profile" className="moderation-back-link" aria-label="Back to profile"><ArrowLeft size={20} /></Link>
      <h1>Review reports</h1>
      <div className="moderation-queues" aria-label="Review queues" role="group">
        <button type="button" aria-pressed={queue === 'reports'} onClick={() => changeQueue('reports')}><Flag size={16} aria-hidden="true" /> Reports</button>
        <button type="button" aria-pressed={queue === 'appeals'} onClick={() => changeQueue('appeals')}><Scale size={16} aria-hidden="true" /> Appeals</button>
      </div>
    </header>
    <div className="moderation-filters">
      <div className="moderation-status" role="group" aria-label={queue === 'appeals' ? 'Appeal status' : 'Report status'}>{(queue === 'appeals' ? ['pending', 'reviewed'] : statuses).map(value =>
        <button key={value} type="button" aria-pressed={status === value}
          onClick={() => { setPage(1); setStatus(value); setNotice('') }}>{capitalize(value)}</button>)}</div>
      {queue === 'reports' && <ForumSelect label="Report type" value={type} onValueChange={next => { setPage(1); setType(next); setNotice('') }} options={types} />}
    </div>
    {notice && <p role="status" className="moderation-feedback">{notice}</p>}
    <QueuePage key={`${queue}:${status}:${type}:${page}`} queue={queue} status={status} type={type} page={page} onPage={setPage} announce={setNotice} onDenied={onDenied} />
  </div>
}

export default function AdminReports() {
  const { user, token, isAuthenticated, clearAdminAccess } = useAuth()
  const location = useLocation()
  if (!isAuthenticated) return <Navigate to="/signin" replace state={{ from: { pathname: location.pathname } }} />
  if (user?.isAdmin !== true) return <div className="moderation-page"><h1>Access denied</h1><p>Administrator access is required.</p><Link className="moderation-text-link" to="/profile"><ArrowLeft size={16} /> Back to profile</Link></div>
  return <ReportsWorkspace key={`${user.id}:${token}`} onDenied={clearAdminAccess} />
}
