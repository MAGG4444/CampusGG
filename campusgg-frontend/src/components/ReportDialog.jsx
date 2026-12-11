import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Ellipsis, EyeOff, Flag, Megaphone, MessageSquareWarning, ShieldAlert } from 'lucide-react'
import ForumSelect from './ForumSelect.jsx'
import './ConfirmationModal.css'
import './ReportDialog.css'

const reportReasons = [
  { value: 'spam', label: 'Spam or advertising', icon: <Megaphone size={17} /> },
  { value: 'harassment', label: 'Harassment or bullying', icon: <MessageSquareWarning size={17} /> },
  { value: 'hate', label: 'Hate or abusive content', icon: <ShieldAlert size={17} /> },
  { value: 'inappropriate', label: 'Inappropriate content', icon: <EyeOff size={17} /> },
  { value: 'other', label: 'Other', icon: <Ellipsis size={17} /> },
]

export default function ReportDialog({ target, onCancel, onSubmit }) {
  const dialog = useRef(null)
  const reasonRef = useRef(null)
  const customReasonRef = useRef(null)
  const titleId = useId()
  const reasonId = useId()
  const errorId = useId()
  const [reason, setReason] = useState('')
  const [customReason, setCustomReason] = useState('')
  const [details, setDetails] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    reasonRef.current?.focus()
    return () => { if (element.open) element.close(); if (target.focus?.isConnected) target.focus.focus({ preventScroll: true }) }
  }, [target])
  async function submit(event) {
    event.preventDefault()
    if (submitting.current) return
    if (!reason) {
      setError('Choose a reason.')
      reasonRef.current?.focus()
      return
    }
    if (reason === 'other' && !customReason.trim()) {
      setError('Describe your reason for this report.')
      customReasonRef.current?.focus()
      return
    }
    submitting.current = true; setBusy(true); setError('')
    try { await onSubmit({ reason, ...(reason === 'other' ? { customReason: customReason.trim() } : {}), details: details.trim() }); onCancel() }
    catch (err) { setError(err.message || 'Unable to submit report.') }
    finally { submitting.current = false; setBusy(false) }
  }
  return createPortal(<dialog ref={dialog} className="confirmation-modal report-dialog" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); if (!busy) onCancel() }}>
    <h2 id={titleId}>Report {target.userId ? `@${target.username}` : target.commentId ? 'Reply' : 'Post'}</h2>
    <form onSubmit={submit} noValidate>
      <div className="report-dialog-field">
        <label htmlFor={reasonId}>Reason</label>
        <ForumSelect id={reasonId} ref={reasonRef} portalContainer={dialog} label="Reason" required
          placeholder="Select a reason" placeholderIcon={<Flag size={17} />}
          value={reason} options={reportReasons} disabled={busy} invalid={Boolean(error && !reason)}
          describedBy={error && !reason ? errorId : undefined}
          onValueChange={value => { setReason(value); setError('') }} />
      </div>
      {reason === 'other' && <label>Other reason
        <textarea ref={customReasonRef} required maxLength={1000} value={customReason} disabled={busy}
          aria-invalid={error && !customReason.trim() ? true : undefined}
          aria-describedby={error && !customReason.trim() ? errorId : undefined}
          onChange={event => { setCustomReason(event.target.value); setError('') }} />
      </label>}
      <label>Additional details (optional) <textarea maxLength={2000} value={details} disabled={busy} onChange={event => setDetails(event.target.value)} /></label>
      {error && <p id={errorId} className="confirmation-modal-error" role="alert">{error}</p>}
      <div className="confirmation-modal-actions"><button className="confirmation-modal-cancel" type="button" disabled={busy} onClick={onCancel}>Cancel</button><button className="confirmation-modal-confirm" type="submit" disabled={busy}>{busy ? 'Submitting...' : 'Submit Report'}</button></div>
    </form>
  </dialog>, document.body)
}
