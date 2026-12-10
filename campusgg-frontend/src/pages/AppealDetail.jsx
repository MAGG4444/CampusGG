import { useEffect, useRef, useState } from 'react'
import { request } from '../api/request.js'
import { useAuth } from '../context/useAuth.js'

export default function AppealDetail({ report, onReviewed, onDenied }) {
  const { token } = useAuth()
  const { appeal } = report
  const [decision, setDecision] = useState('')
  const [response, setResponse] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const operation = useRef(null)
  const heading = useRef(null)
  const isWarning = report.action === 'warn'
  const originalAction = isWarning ? 'Warning' : report.type === 'post' ? 'Post removal' : 'Reply removal'
  const player = report.targetName ? `@${report.targetName}` : 'the player'
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    return () => operation.current?.abort()
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (operation.current || !decision || !report.canReview) return
    if (!response.trim()) { setError('Explain your decision to the player.'); return }
    const controller = new AbortController()
    operation.current = controller
    setSaving(true)
    setError('')
    try {
      await request(`/admin/appeals/${report.type}/${encodeURIComponent(report.id)}`, {
        method: 'PATCH', token, signal: controller.signal,
        body: JSON.stringify({ status: decision, response: response.trim() }),
      })
      if (!controller.signal.aborted) onReviewed('Decision sent to the player.')
    } catch (err) {
      if (controller.signal.aborted) return
      if (err.status === 401 || err.status === 403) onDenied()
      else if (err.status === 409 || err.status === 404) onReviewed(err.message || 'This appeal has changed. The queue has been refreshed.')
      else setError(err.message || 'Could not save the appeal decision.')
    } finally {
      operation.current = null
      if (!controller.signal.aborted) setSaving(false)
    }
  }

  const overturnEffect = isWarning ? 'Withdraw the warning from the player’s record.'
    : `Overturn the removal on the player’s record. The ${report.type} stays removed.`
  return <section id="moderation-detail" className="moderation-detail" aria-labelledby="appeal-heading">
    <h2 ref={heading} tabIndex={-1} id="appeal-heading">{originalAction} appeal</h2>
    <div className="moderation-appeal-meta">
      {report.targetName && <strong>{player}</strong>}
      <time dateTime={appeal.submittedAt}>{new Date(appeal.submittedAt).toLocaleString()}</time>
    </div>
    <section className="moderation-context">
      <h3>Reason for appeal</h3>
      <p className="moderation-body-text">{appeal.reason}</p>
    </section>
    <section className="moderation-context">
      <h3>Original notice</h3>
      {report.postTitle && <strong>{report.postTitle}</strong>}
      <p className="moderation-body-text">{report.message}</p>
      {(report.reason || report.content || report.reviewNote) && <details className="moderation-evidence">
        <summary>Review evidence</summary>
        <dl className="moderation-facts">
          {report.reason && <div><dt>Report reason</dt><dd>{report.reason === 'other' && report.customReason ? report.customReason : report.reason}</dd></div>}
          {report.details && <div><dt>Report details</dt><dd>{report.details}</dd></div>}
          {report.parentContent && <div><dt>Parent reply</dt><dd>{report.parentContent}</dd></div>}
          {report.content && <div><dt>Reported {report.type === 'user' ? 'bio' : report.type}</dt><dd>{report.content}</dd></div>}
          {report.reviewerUsername && <div><dt>Reviewed by</dt><dd>@{report.reviewerUsername}</dd></div>}
          {report.reviewNote && <div><dt>Internal note</dt><dd>{report.reviewNote}</dd></div>}
        </dl>
      </details>}
    </section>
    {appeal.status !== 'pending' ? <section className="moderation-context">
      <h3>{appeal.status === 'upheld' ? 'Decision upheld' : isWarning ? 'Warning withdrawn' : 'Removal overturned'}</h3>
      <div className="moderation-appeal-meta">
        {report.appealReviewerUsername && <strong>@{report.appealReviewerUsername}</strong>}
        {appeal.reviewedAt && <time dateTime={appeal.reviewedAt}>{new Date(appeal.reviewedAt).toLocaleString()}</time>}
      </div>
      <dl className="moderation-facts"><div><dt>Reply to player</dt><dd>{appeal.response}</dd></div></dl>
    </section> : !report.canReview ? <p className="moderation-context">Another administrator must review your appeal.</p>
      : <form className="moderation-decision" onSubmit={submit}>
        <fieldset className="moderation-choices" disabled={saving}>
          <legend>Appeal decision</legend>
          {[
            ['upheld', 'Uphold decision', `Keep the original ${isWarning ? 'warning' : 'removal'} in effect.`],
            ['overturned', 'Overturn decision', overturnEffect],
          ].map(([value, label, explanation]) => <label key={value} className="moderation-choice">
            <input type="radio" name="appeal-outcome" value={value} checked={decision === value}
              onChange={() => { setDecision(value); setError('') }} />
            <span><strong>{label}</strong><small>{explanation}</small></span>
          </label>)}
        </fieldset>
        {decision && <>
          <label htmlFor="appeal-response">Reply to {player}</label>
          <textarea id="appeal-response" value={response} onChange={event => setResponse(event.target.value)}
            required maxLength={2000} rows={3} disabled={saving} placeholder="Explain the outcome of this appeal" />
          <div className="moderation-decision-actions">
            <button type="submit" className="moderation-primary" disabled={saving || !response.trim()}>
              {saving ? 'Sending…' : decision === 'upheld' ? 'Confirm and uphold' : 'Confirm and overturn'}
            </button>
          </div>
        </>}
        {error && <p role="alert">{error}</p>}
      </form>}
  </section>
}
