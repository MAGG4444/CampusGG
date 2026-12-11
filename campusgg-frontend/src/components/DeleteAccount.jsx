import { useEffect, useId, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import './ConfirmationModal.css'

function DeleteAccountDialog({ username, onDelete, onClose, trigger }) {
  const dialog = useRef(null)
  const input = useRef(null)
  const pending = useRef(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()
  const descriptionId = useId()
  const errorId = useId()

  useEffect(() => {
    const element = dialog.current
    const opener = trigger.current
    element.showModal()
    input.current.focus()
    return () => {
      if (element.open) element.close()
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [trigger])

  async function submit(event) {
    event.preventDefault()
    if (pending.current || !password) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await onDelete(password)
    } catch (err) {
      if (err.status === 403) {
        setPassword('')
        setError('Incorrect password. Enter your current password to try again.')
        input.current?.focus()
      } else {
        setError(err.message || 'Could not delete your account. Please try again.')
      }
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return <dialog ref={dialog} className="confirmation-modal account-delete-dialog"
    aria-labelledby={titleId} aria-describedby={descriptionId}
    onCancel={event => { event.preventDefault(); if (!pending.current) onClose() }}>
    <form onSubmit={submit}>
      <h2 id={titleId}>Delete @{username}?</h2>
      <p id={descriptionId}>This permanently deletes your profile, game links, connections, messages, and posts, including replies to those posts. This cannot be undone.</p>
      <label className="account-delete-password">
        Current password
        <input ref={input} type="password" autoComplete="current-password" required value={password}
          readOnly={busy} aria-describedby={error ? errorId : undefined}
          onChange={event => { setPassword(event.target.value); setError('') }} />
      </label>
      {error && <p id={errorId} className="confirmation-modal-error" role="alert">{error}</p>}
      <div className="confirmation-modal-actions">
        <button type="button" className="confirmation-modal-cancel" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="confirmation-modal-confirm confirmation-modal-danger" disabled={busy || !password}>
          {busy ? 'Deleting…' : 'Permanently delete account'}
        </button>
      </div>
    </form>
  </dialog>
}

export default function DeleteAccount({ username, onDelete }) {
  const trigger = useRef(null)
  const [open, setOpen] = useState(false)
  return <div className="profile-account-delete">
    <button type="button" ref={trigger} className="profile-danger-button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Trash2 size={16} aria-hidden="true" /> Delete account
    </button>
    {open && <DeleteAccountDialog username={username} onDelete={onDelete} onClose={() => setOpen(false)} trigger={trigger} />}
  </div>
}
