import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle } from 'lucide-react'
import './ConfirmationModal.css'

export default function ConfirmationModal({ title, message, confirmLabel, cancelLabel = 'Cancel', destructive, busy, error, onCancel, onConfirm, returnFocus, secondaryAction }) {
  const dialogRef = useRef(null)
  const cancelRef = useRef(null)
  const returnFocusRef = useRef(returnFocus)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    const trigger = returnFocusRef.current || document.activeElement
    dialog.showModal()
    cancelRef.current?.focus()
    return () => {
      if (dialog.open) dialog.close()
      if (trigger?.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [])

  function handleKeyDown(event) {
    if (event.key !== 'Tab') return
    const controls = [...dialogRef.current.querySelectorAll('button:not(:disabled)')]
    if (!controls.length) { event.preventDefault(); return }
    if (event.shiftKey && document.activeElement === controls[0]) {
      event.preventDefault()
      controls[controls.length - 1].focus()
    } else if (!event.shiftKey && document.activeElement === controls[controls.length - 1]) {
      event.preventDefault()
      controls[0].focus()
    }
  }

  const cancelButton = (
    <button ref={cancelRef} type="button" className="confirmation-modal-cancel" disabled={busy} onClick={onCancel}>{cancelLabel}</button>
  )

  return createPortal(
    <dialog ref={dialogRef} className={secondaryAction ? 'confirmation-modal confirmation-modal-with-choice' : 'confirmation-modal'} role="alertdialog" aria-modal="true"
      aria-labelledby={titleId} aria-describedby={descriptionId} onKeyDown={handleKeyDown}
      onCancel={(event) => { event.preventDefault(); if (!busy) onCancel() }}>
      <div className="confirmation-modal-heading">
        <span className={`confirmation-modal-icon ${destructive ? 'confirmation-modal-icon-danger' : ''}`}><AlertTriangle size={22} aria-hidden="true" /></span>
        <h2 id={titleId}>{title}</h2>
      </div>
      <p id={descriptionId}>{message}</p>
      {error && <p className="confirmation-modal-error" role="alert">{error}</p>}
      <div className="confirmation-modal-actions">
        {!secondaryAction && cancelButton}
        {secondaryAction && (
          <button type="button" className="confirmation-modal-secondary" disabled={busy} onClick={secondaryAction.onClick}>{secondaryAction.label}</button>
        )}
        <button type="button" className={`confirmation-modal-confirm ${destructive ? 'confirmation-modal-danger' : ''}`}
          disabled={busy} onClick={onConfirm}>{busy ? 'Processing...' : confirmLabel}</button>
        {secondaryAction && cancelButton}
      </div>
    </dialog>, document.body,
  )
}
