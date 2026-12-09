import { useEffect, useRef, useState } from 'react'
import ConfirmationModal from './ConfirmationModal.jsx'
import { Gamepad2, ImagePlus, Plus, Search, Trash2, UserRound, X } from 'lucide-react'
import {
  experienceLevels,
  profileLimits,
  rolesForGame,
  sameGame,
  suggestedGames,
} from '../utils/profile.js'

export function ProfileLeaveDialog({ blocker }) {
  const dialog = useRef(null)
  useEffect(() => {
    if (blocker.state === 'blocked' && !dialog.current.open) {
      dialog.current.showModal()
    } else if (blocker.state !== 'blocked' && dialog.current.open) {
      dialog.current.close()
    }
  }, [blocker.state])
  return (
    <dialog ref={dialog} className="profile-leave-dialog"
      aria-labelledby="profile-leave-title"
      onCancel={(event) => { event.preventDefault(); blocker.reset?.() }}>
      <h2 id="profile-leave-title">Leave without saving?</h2>
      <p>Your unsaved profile changes will be lost.</p>
      <div className="profile-edit-actions">
        <button type="button" className="profile-secondary-button"
          onClick={() => blocker.reset?.()}>Stay</button>
        <button type="button" className="profile-danger-button"
          onClick={() => blocker.proceed?.()}>Leave page</button>
      </div>
    </dialog>
  )
}

function FieldError({ field, message }) {
  return message ? (
    <p className="profile-error" id={`profile-${field}-error`} role="alert">
      {message}
    </p>
  ) : null
}

function SettingsNav({ activeSection, onChange }) {
  return (
    <nav className="profile-settings-nav" aria-label="Profile settings sections">
      <button type="button" aria-current={activeSection === 'basic' ? 'page' : undefined}
        onClick={() => onChange('basic')}>
        <UserRound size={18} aria-hidden="true" />
        <span>Basic Info</span>
      </button>
      <button type="button" aria-current={activeSection === 'gaming' ? 'page' : undefined}
        onClick={() => onChange('gaming')}>
        <Gamepad2 size={18} aria-hidden="true" />
        <span>Gaming Profile</span>
      </button>
    </nav>
  )
}

const AVATAR_SIZE = 128
const AVATAR_API = import.meta.env.VITE_API_URL || 'http://localhost:3000'
function AvatarPreview({ pixels, user }) {
  const canvas = useRef(null)
  useEffect(() => {
    if (typeof pixels !== 'string' || !canvas.current) return
    const raw = Uint8ClampedArray.from(atob(pixels), char => char.charCodeAt(0))
    canvas.current.getContext('2d').putImageData(new ImageData(raw, AVATAR_SIZE, AVATAR_SIZE), 0, 0)
  }, [pixels])
  const existing = pixels === undefined && user.profilePictureVersion
  return <div className="profile-avatar-preview">
      {typeof pixels === 'string' ? <canvas ref={canvas} width={AVATAR_SIZE} height={AVATAR_SIZE} aria-label="Cropped picture preview" /> : existing ? <img src={`${AVATAR_API}/users/${encodeURIComponent(user.id)}/avatar?v=${encodeURIComponent(user.profilePictureVersion)}`} alt="Current profile picture" /> : <span>{(user.displayName || user.username || '?').charAt(0).toUpperCase()}</span>}
    </div>
}

function AvatarEditor({ editor, user }) {
  const [open, setOpen] = useState(false)
  const [crop, setCrop] = useState({ source: null, zoom: 1 })
  const trigger = useRef(null)
  function close() {
    setOpen(false)
    trigger.current?.focus()
  }
  return <div className="profile-avatar-editor">
    <AvatarPreview pixels={editor.values.avatarPixels} user={user} />
    <button type="button" ref={trigger} className="avatar-trigger" aria-haspopup="dialog"
      onClick={() => setOpen(true)}>Change/Remove</button>
    {open && <AvatarDialog user={user} initialPixels={editor.values.avatarPixels} crop={crop}
      onCancel={close} onApply={(pixels, nextCrop) => {
        editor.change('avatarPixels', pixels)
        setCrop(nextCrop)
        close()
      }} />}
  </div>
}

function AvatarDialog({ user, initialPixels, crop, onCancel, onApply }) {
  const dialog = useRef(null)
  const sequence = useRef(0)
  const [pixels, setPixels] = useState(initialPixels)
  const [source, setSource] = useState(crop.source)
  const [zoom, setZoom] = useState(crop.zoom)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => { sequence.current += 1; node.close() }
  }, [])
  function apply(image, scale) {
    const side = Math.min(image.naturalWidth, image.naturalHeight) / scale
    const left = (image.naturalWidth - side) / 2
    const top = (image.naturalHeight - side) / 2
    const target = document.createElement('canvas')
    target.width = target.height = AVATAR_SIZE
    const ctx = target.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(image, left, top, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE)
    const bytes = ctx.getImageData(0, 0, AVATAR_SIZE, AVATAR_SIZE).data
    let raw = ''
    for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192))
    setPixels(btoa(raw))
  }
  async function choose(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const id = ++sequence.current
    setError(''); setLoading(false)
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) { setError('Choose a JPEG, PNG or WebP image up to 8 MB.'); return }
    setLoading(true)
    const url = URL.createObjectURL(file)
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      if (id !== sequence.current) return
      if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 40_000_000) throw new Error('Image is too large.')
      apply(image, 1); setSource(image); setZoom(1)
    } catch (err) { if (id === sequence.current) setError(err.message || 'Could not read this image.') }
    finally { URL.revokeObjectURL(url); if (id === sequence.current) setLoading(false) }
  }
  const hasPicture = typeof pixels === 'string' || (pixels === undefined && user.profilePictureVersion)
  function removePicture() {
    sequence.current += 1
    setLoading(false)
    setError('')
    setSource(null)
    setZoom(1)
    setPixels(user.profilePictureVersion ? null : undefined)
  }
  return <dialog ref={dialog} className="avatar-dialog" aria-labelledby="avatar-dialog-title"
    onCancel={event => { event.preventDefault(); onCancel() }}>
    <h2 id="avatar-dialog-title">Edit avatar</h2>
    <AvatarPreview pixels={pixels} user={user} />
    <div className="avatar-upload">
      <div className="avatar-actions">
        <label className="avatar-file">
          <ImagePlus size={16} aria-hidden="true" />{hasPicture ? 'Change picture' : 'Choose picture'}
          <input type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="avatar-formats"
            onChange={choose} />
        </label>
      </div>
      <small id="avatar-formats">JPEG, PNG or WebP, up to 8 MB.</small>
      {loading && <p role="status">Preparing image...</p>}
      {error && <p role="alert" className="profile-error">{error}</p>}
    </div>
    {source && <div className="profile-avatar-crop">
      <label>
        <span>Zoom</span><span aria-hidden="true">{Math.round(zoom * 100)}%</span>
        <input type="range" min="1" max="3" step="0.05" value={zoom}
          aria-valuetext={`${Math.round(zoom * 100)} percent`}
          onChange={event => {
            const scale = Number(event.target.value)
            setZoom(scale)
            apply(source, scale)
          }} />
      </label>
    </div>}
    <footer className="avatar-dialog-actions">
      {hasPicture && <button type="button" className="avatar-remove"
        onClick={removePicture} aria-label="Remove picture">Remove</button>}
      <button type="button" className="profile-secondary-button" onClick={onCancel}>Cancel</button>
      <button type="button" className="profile-save-button" disabled={loading || pixels === initialPixels}
        onClick={() => onApply(pixels, { source, zoom })}>Apply</button>
    </footer>
  </dialog>
}

function BasicInfo({ editor, user, firstInput }) {
  const { values, errors, change } = editor
  return (
    <section className="profile-settings-panel" aria-label="Basic Info">
      <div className="profile-form-grid">
        <AvatarEditor editor={editor} user={user} />
        <div className="profile-account-fields">
          <label className="profile-edit-field" htmlFor="profile-displayName">
            <span className="account-label">Display Name</span>
            <input ref={firstInput} id="profile-displayName"
              value={values.displayName} maxLength={profileLimits.displayName}
              required autoComplete="nickname"
              onChange={(event) => change('displayName', event.target.value)}
              aria-invalid={Boolean(errors.displayName)}
              aria-describedby={errors.displayName ? 'profile-displayName-error' : undefined} />
            <FieldError field="displayName" message={errors.displayName} />
          </label>
          <dl className="profile-static-field"><dt>Username</dt><dd>@{user.username}</dd></dl>
          <dl className="profile-static-field profile-email-field"><dt>Email</dt><dd>{user.email}</dd></dl>
        </div>
        <label className="profile-edit-field profile-bio-field" htmlFor="profile-bio">
          <span className="profile-field-label">Bio
            <span>{values.bio.length}/{profileLimits.bio}</span>
          </span>
          <textarea id="profile-bio" value={values.bio}
            maxLength={profileLimits.bio} rows={5}
            placeholder="Share what you play and what kind of teammates you enjoy."
            onChange={(event) => change('bio', event.target.value)}
            aria-invalid={Boolean(errors.bio)}
            aria-describedby={errors.bio ? 'profile-bio-error' : undefined} />
          <FieldError field="bio" message={errors.bio} />
        </label>
      </div>
    </section>
  )
}

function GamePicker({ profiles, addGame }) {
  const dialog = useRef(null)
  const search = useRef(null)
  const trigger = useRef(null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const term = query.trim()
  const hasGame = name => profiles.some(profile => sameGame(profile.game, name))
  const matches = suggestedGames.filter(name =>
    name.toLowerCase().includes(term.toLowerCase()) || sameGame(name, term))
  const allowCustom = term && !suggestedGames.some(name => sameGame(name, term))

  function choose(name) {
    const message = addGame(name)
    if (message) setError(message)
    else dialog.current.close()
  }

  return <>
    <div className="profile-games-toolbar">
      <span>{profiles.length} / {profileLimits.games} games</span>
      <button type="button" className="profile-secondary-button" disabled={profiles.length >= profileLimits.games}
        ref={trigger} aria-haspopup="dialog" onClick={() => {
          setQuery('')
          setError('')
          dialog.current.showModal()
          search.current.focus()
        }}><Plus size={16} aria-hidden="true" />Add game</button>
    </div>
    <dialog ref={dialog} className="profile-game-drawer" onClose={() => trigger.current?.focus()} aria-labelledby="game-picker-title">
      <header><h2 id="game-picker-title">Add a game</h2>
        <button type="button" aria-label="Close game picker" onClick={() => dialog.current.close()}><X size={20} /></button>
      </header>
      <label className="game-picker-search"><Search size={18} aria-hidden="true" />
        <input ref={search} type="search" aria-label="Search or enter a game" placeholder="Search or enter a game"
          maxLength={profileLimits.gameName} value={query} onChange={event => { setQuery(event.target.value); setError('') }}
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            const name = matches.find(game => sameGame(game, term)) || (allowCustom ? term : '')
            if (name && !hasGame(name)) choose(name)
          }} />
      </label>
      <ul className="game-picker-list">
        {(allowCustom ? [...matches, term] : matches).map(name => (
          <li key={name}><button type="button" disabled={hasGame(name)} onClick={() => choose(name)}>
            {name}{hasGame(name) ? <small>Added</small> : <Plus size={16} aria-hidden="true" />}
          </button></li>
        ))}
      </ul>
      {error && <p role="alert" className="profile-error">{error}</p>}
    </dialog>
  </>
}

function GamingProfile({ editor }) {
  const { values, errors } = editor
  return (
    <section className="profile-settings-panel" aria-label="Gaming Profile">
      <GamePicker profiles={values.gamingProfiles} addGame={editor.addGame} />
      <FieldError field="gamingProfiles" message={errors.gamingProfiles} />

      <div className="profile-game-edit-list">
        {values.gamingProfiles.map((profile, index) => {
          const roles = rolesForGame(profile.game)
          return (
            <section className="profile-game-editor" key={profile.game}
              aria-labelledby={`profile-game-${index}`}>
              <div className="profile-game-editor-heading">
                <h3 id={`profile-game-${index}`}>{profile.game}</h3>
                <label className="profile-game-level">
                  Experience
                  <select aria-label={`Experience level for ${profile.game}`}
                    value={profile.experienceLevel}
                    onChange={event => editor.changeExperience(profile.game, event.target.value)}>
                    {experienceLevels.map(level => <option key={level}>{level}</option>)}
                  </select>
                </label>
                <button type="button" title={`Remove ${profile.game}`}
                  aria-label={`Remove ${profile.game}`} onClick={() => editor.removeGame(profile.game)}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
              {roles.length > 0 && <div className="profile-role-options" role="group"
                aria-label={`Preferred roles for ${profile.game}`}>
                <span className="profile-roles-label">Preferred roles</span>
                {roles.map(role => (
                  <button key={role} type="button" aria-pressed={profile.preferredRoles.includes(role)}
                    onClick={() => editor.toggleRole(profile.game, role)}>{role}</button>
                ))}
              </div>}
            </section>
          )
        })}
      </div>
      {!values.gamingProfiles.length && (
        <div className="profile-empty-note">
          <Gamepad2 size={20} aria-hidden="true" />
          <span>Add a game to set roles and experience.</span>
        </div>
      )}
    </section>
  )
}

export default function ProfileEditor({ editor, user }) {
  const [confirmCancel, setConfirmCancel] = useState(false)
  const firstInput = useRef(null)
  useEffect(() => {
    if (editor.activeSection === 'basic') firstInput.current?.focus()
  }, [editor.activeSection])

  return (
    <form className="profile-edit-form" noValidate onSubmit={editor.save}
      aria-label="Edit Profile" aria-busy={editor.isSaving}>
      <fieldset className="profile-edit-fields" disabled={editor.isSaving}>
        <legend className="sr-only">Edit your profile</legend>
        <SettingsNav activeSection={editor.activeSection}
          onChange={editor.setActiveSection} />
        <div className="profile-settings-content">
          {editor.activeSection === 'basic'
            ? <BasicInfo editor={editor} user={user} firstInput={firstInput} />
            : <GamingProfile editor={editor} />}
          <div className="profile-edit-actions">
            <button className="profile-save-button" type="submit"
              disabled={editor.isSaving}>
              {editor.isSaving ? 'Saving…' : 'Save Changes'}
            </button>
            <button className="profile-secondary-button" type="button"
              disabled={editor.isSaving} onClick={() => editor.dirty ? setConfirmCancel(true) : editor.discard()}>Cancel</button>
          </div>
        </div>
      </fieldset>
      {confirmCancel && <ConfirmationModal
        title="Discard profile changes?"
        message="Leaving now will discard your unsaved profile changes."
        cancelLabel="Keep editing" confirmLabel="Discard changes" destructive
        onCancel={() => setConfirmCancel(false)} onConfirm={editor.discard} />}
    </form>
  )
}
