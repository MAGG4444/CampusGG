import { useEffect, useRef, useState } from 'react'
import { request } from '../api/request.js'
import GameSelect from './GameSelect.jsx'
import { experienceLevels, rolesForGame } from '../utils/profile.js'
import './EditLobbyDialog.css'

export default function EditLobbyDialog({ lobby, token, memberCount, onClose, onSaved }) {
  const dialog = useRef(null)
  const lock = useRef(false)
  const [form, setForm] = useState(() => ({ lobbyName: lobby.lobbyName, subtitle: lobby.subtitle ?? '', details: lobby.details, game: lobby.game ?? '', skillLevel: lobby.skillLevel ?? '', neededRoles: lobby.neededRoles ?? [], tags: (lobby.tags ?? []).join(', '), participantLimit: lobby.participantLimit == null ? '' : String(lobby.participantLimit), visibility: lobby.visibility }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { const node = dialog.current; node.showModal(); return () => node.close() }, [])
  const change = (field, value) => setForm(current => ({ ...current, [field]: value }))
  async function save(event) {
    event.preventDefault()
    if (lock.current) return
    const participantLimit = form.participantLimit === '' ? undefined : Number(form.participantLimit)
    if (participantLimit !== undefined && (!Number.isSafeInteger(participantLimit) || participantLimit < Math.max(1, memberCount))) { setError('Maximum players cannot be below the current member count.'); return }
    lock.current = true; setBusy(true); setError('')
    try {
      const updated = await request(`/lobbies/${encodeURIComponent(lobby.id)}`, { method: 'PATCH', token, body: JSON.stringify({ ...form, tags: form.tags.split(',').map(tag => tag.trim()).filter(Boolean), participantLimit }) })
      onSaved(updated)
    } catch (err) { setError(err.message || 'Could not save lobby.') }
    finally { lock.current = false; setBusy(false) }
  }
  return <dialog ref={dialog} className="edit-lobby-dialog" aria-labelledby="edit-lobby-title" onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <form onSubmit={save}>
      <h2 id="edit-lobby-title">Edit Lobby</h2>
      <fieldset disabled={busy}>
        <label>Lobby name<input required maxLength={60} value={form.lobbyName} onChange={event => change('lobbyName', event.target.value)} /></label>
        <label>Short description<input maxLength={160} value={form.subtitle} onChange={event => change('subtitle', event.target.value)} /></label>
        <label>Description<textarea required maxLength={500} rows={4} value={form.details} onChange={event => change('details', event.target.value)} /></label>
        <label htmlFor="edit-lobby-game">Game</label><GameSelect id="edit-lobby-game" value={form.game} onChange={game => setForm(current => ({ ...current, game, neededRoles: [] }))} />
        <label>Skill level<select value={form.skillLevel} onChange={event => change('skillLevel', event.target.value)}><option value="">Any skill</option>{experienceLevels.map(level => <option key={level}>{level}</option>)}</select></label>
        {rolesForGame(form.game).length > 0 && <div className="edit-lobby-roles"><strong>Roles needed</strong>{rolesForGame(form.game).map(role => <label key={role}><input type="checkbox" checked={form.neededRoles.includes(role)} onChange={event => change('neededRoles', event.target.checked ? [...form.neededRoles, role] : form.neededRoles.filter(item => item !== role))} />{role}</label>)}</div>}
        <label>Tags (comma-separated)<input value={form.tags} onChange={event => change('tags', event.target.value)} /></label>
        <label>Maximum players (blank for unlimited)<input type="number" min={Math.max(1, memberCount)} step={1} value={form.participantLimit} onChange={event => change('participantLimit', event.target.value)} /></label>
        <label>Visibility<select value={form.visibility} onChange={event => change('visibility', event.target.value)}><option value="public">Public</option><option value="private">Private</option><option value="friends">Visible to Friends</option></select></label>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="edit-lobby-actions"><button type="button" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Changes'}</button></div>
    </form>
  </dialog>
}
