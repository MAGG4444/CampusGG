import { useEffect, useRef, useState } from 'react'
import { request } from '../api/request.js'
import { validateLobbyForm } from '../utils/lobbyForm.js'
import { participantLimitPayload } from '../utils/lobbyCapacity.js'
import { rolesForGame } from '../utils/profile.js'
import ConfirmationModal from './ConfirmationModal.jsx'
import LobbyFormFields from './LobbyFormFields.jsx'
import '../pages/CreateLobby.css'
import '../pages/CreatePost.css'
import './EditLobbyDialog.css'

function initialForm(lobby) {
  return {
    lobbyName: lobby.lobbyName,
    details: lobby.details ?? '',
    game: lobby.game ?? '',
    skillLevel: lobby.skillLevel ?? '',
    neededRoles: lobby.neededRoles ?? [],
    tags: lobby.tags?.length ? lobby.tags : ['All Categories'],
    participantLimit: lobby.participantLimit ?? 'unlimited',
    visibility: lobby.visibility,
  }
}

function hasChanges(initial, form) {
  return Object.entries(form).some(([field, value]) => {
    const original = initial[field]
    if (Array.isArray(value)) {
      return value.length !== original.length || value.some(item => !original.includes(item))
    }
    return value !== original
  })
}

export default function EditLobbyDialog({ lobby, token, memberCount, onClose, onSaved }) {
  const dialog = useRef(null)
  const lock = useRef(false)
  const [initial] = useState(() => initialForm(lobby))
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmDiscard, setConfirmDiscard] = useState(false)

  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])

  function cancel() {
    if (lock.current) return
    if (hasChanges(initial, form)) setConfirmDiscard(true)
    else onClose()
  }

  function change(field, value) {
    setForm(current => ({ ...current, [field]: value }))
    setErrors(current => ({ ...current, [field]: undefined }))
    setError('')
  }

  function toggle(field, item) {
    const selected = form[field]
    change(field, selected.includes(item) ? selected.filter(value => value !== item) : [...selected, item])
  }

  function changeGame(game) {
    const allowed = rolesForGame(game)
    change('game', game)
    change('neededRoles', form.neededRoles.filter(role => allowed.includes(role)))
  }

  async function save(event) {
    event.preventDefault()
    if (lock.current || confirmDiscard) return
    const nextErrors = validateLobbyForm(form)
    if (typeof form.participantLimit === 'number' && form.participantLimit < memberCount) {
      nextErrors.participantLimit = 'Maximum players cannot be below the current member count.'
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const { participantLimit, ...fields } = form
      const updated = await request(`/lobbies/${encodeURIComponent(lobby.id)}`, {
        method: 'PATCH', token,
        body: JSON.stringify({
          ...fields,
          lobbyName: form.lobbyName.trim(),
          details: form.details.trim(),
          tags: form.tags.filter(tag => tag !== 'All Categories'),
          ...participantLimitPayload(participantLimit),
        }),
      })
      onSaved(updated)
    } catch (err) {
      setError(err.message || 'Could not save lobby.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return <>
    <dialog ref={dialog} className="edit-lobby-dialog" aria-labelledby="edit-lobby-title"
      onCancel={event => { event.preventDefault(); cancel() }}>
      <h2 id="edit-lobby-title">Edit Lobby</h2>
      <form onSubmit={save}>
        <fieldset disabled={busy} className="create-lobby-page create-post-page create-lobby-editor-page">
          <LobbyFormFields formData={form} errors={errors} updateField={change} changeGame={changeGame}
            toggleTag={tag => toggle('tags', tag)} toggleNeededRole={role => toggle('neededRoles', role)}
            savedTags={initial.tags} memberCount={memberCount} />
          {error && <p className="field-error" role="alert">{error}</p>}
          <div className="create-actions create-post-actions">
            <button type="button" className="footer-action footer-save" onClick={cancel}>Cancel</button>
            <button type="submit" className="footer-action footer-publish">{busy ? 'Saving…' : 'Save Changes'}</button>
          </div>
        </fieldset>
      </form>
    </dialog>
    {confirmDiscard && <ConfirmationModal title="Discard changes?" message="Your edits to this lobby will be lost."
      cancelLabel="Keep editing" confirmLabel="Discard changes" destructive
      onCancel={() => setConfirmDiscard(false)} onConfirm={onClose} />}
  </>
}
