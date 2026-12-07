import { apiFetch } from '../api/request.js'
import { draftEditorReturnTo } from '../utils/myContentNavigation.js'
import { useState } from 'react'
import { ArrowLeft, FilePenLine } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { useDraftEditor } from '../hooks/useDraftEditor.js'
import DraftNavigationDialog from '../components/DraftNavigationDialog.jsx'
import GameSelect from '../components/GameSelect.jsx'
import './CreateLobby.css'
import './CreatePost.css'
import { participantLimitOptions, participantLimitPayload } from '../utils/lobbyCapacity.js'
import {
  canonicalGameName,
  experienceLevels,
  rolesForGame,
} from '../utils/profile.js'


const tagOptions = [
  'All Categories',
  'Strategy',
  'LFG',
  'Meta Analysis',
  'Tournaments',
]

const visibilityOptions = [
  { label: 'Public', value: 'public' },
  { label: 'Private', value: 'private' },
  { label: 'Visible to Friends', value: 'friends' },
]

const maxLobbyNameLength = 60
const maxDetailsLength = 500

function CreateLobby() {
  const navigate = useNavigate()
  const location = useLocation()
  // Saving a new draft adds draftId to the URL without changing its entry point.
  const [backPath] = useState(() => draftEditorReturnTo(location, '/lobby'))
  const fromDrafts = backPath === '/my-content?tab=drafts'
  const { token } = useAuth()

  const [errors, setErrors] = useState({})
  const [isPublishing, setIsPublishing] = useState(false)
  const [prefill] = useState(() => {
    const params = new URLSearchParams(location.search)
    const game = canonicalGameName(params.get('game')?.trim() ?? '')
    const allowedRoles = new Set(
      rolesForGame(game).map((role) => role.toLowerCase()),
    )
    const neededRoles = (params.get('roles') ?? '')
      .split(',')
      .map((role) => role.trim())
      .filter((role) => role && allowedRoles.has(role.toLowerCase()))
    return {
      ...(game ? { game } : {}),
      ...(neededRoles.length > 0 ? { neededRoles } : {}),
    }
  })
  const {
    formData, setFormData, statusMessage, setStatusMessage, blocked,
    hasSavedDraft, save: handleSave, discard, completePublish,
    navigationBlocker,
  } = useDraftEditor('lobby', isPublishing, prefill)

  function updateField(field, value) {
    setFormData((currentData) => ({
      ...currentData,
      [field]: value,
    }))

    setErrors((currentErrors) => {
      const nextErrors = { ...currentErrors }
      delete nextErrors[field]
      return nextErrors
    })

    setStatusMessage('')
  }

  function toggleTag(tag) {
    setFormData((currentData) => {
      const hasTag = currentData.tags.includes(tag)

      const nextTags = hasTag
        ? currentData.tags.filter((selectedTag) => selectedTag !== tag)
        : [...currentData.tags, tag]

      return {
        ...currentData,
        tags: nextTags,
      }
    })

    setErrors((currentErrors) => {
      const nextErrors = { ...currentErrors }
      delete nextErrors.tags
      return nextErrors
    })

    setStatusMessage('')
  }

  function changeGame(game) {
    const allowedRoles = new Set(
      rolesForGame(game).map((role) => role.toLowerCase()),
    )
    setFormData((currentData) => ({
      ...currentData,
      game,
      neededRoles: currentData.neededRoles.filter((role) =>
        allowedRoles.has(role.toLowerCase()),
      ),
    }))
    setErrors((currentErrors) => {
      const nextErrors = { ...currentErrors }
      delete nextErrors.game
      return nextErrors
    })
    setStatusMessage('')
  }

  function toggleNeededRole(role) {
    setFormData((currentData) => ({
      ...currentData,
      neededRoles: currentData.neededRoles.includes(role)
        ? currentData.neededRoles.filter((selected) => selected !== role)
        : [...currentData.neededRoles, role],
    }))
    setStatusMessage('')
  }

  function validateForm() {
    const nextErrors = {}

    if (!formData.lobbyName.trim()) {
      nextErrors.lobbyName = 'Lobby name is required.'
    } else if (formData.lobbyName.trim().length > maxLobbyNameLength) {
      nextErrors.lobbyName =
        `Lobby name must be ${maxLobbyNameLength} characters or fewer.`
    }

    if (formData.details.trim().length > maxDetailsLength) {
      nextErrors.details =
        `Description must be ${maxDetailsLength} characters or fewer.`
    }

    if (formData.game.trim().length > 50) {
      nextErrors.game = 'Game must be at most 50 characters.'
    }

    if (formData.tags.length === 0) {
      nextErrors.tags = 'Please select at least one tag.'
    }

    if (!formData.participantLimit) {
      nextErrors.participantLimit = 'Please choose a participant limit.'
    }

    if (!formData.visibility) {
      nextErrors.visibility = 'Please choose a visibility option.'
    }

    return nextErrors
  }

  // ============================================================
  // PUBLISH LOBBY TO POSTGRESQL
  // ============================================================

  async function handlePublish(event) {
    event.preventDefault()

    if (blocked) return

    if (isPublishing) {
      return
    }

    const validationErrors = validateForm()

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      setStatusMessage('Please fix the highlighted fields.')
      return
    }

    if (!token) {
      setStatusMessage('Please sign in before publishing a lobby.')
      return
    }

    setErrors({})
    setStatusMessage('')
    setIsPublishing(true)

    try {
      // "All Categories" is a UI option, not an actual lobby tag.
      const selectedTags = formData.tags.filter(
        (tag) => tag !== 'All Categories',
      )

      // Map existing frontend fields to the backend CreateLobbyDto.
      const lobbyData = {
        lobbyName: formData.lobbyName.trim(),
        ...(formData.details.trim() ? { details: formData.details.trim() } : {}),
        visibility: formData.visibility,

        ...(formData.game.trim()
          ? { game: formData.game.trim() }
          : {}),

        ...(formData.skillLevel
          ? { skillLevel: formData.skillLevel }
          : {}),

        ...(formData.neededRoles.length > 0
          ? { neededRoles: formData.neededRoles }
          : {}),

        ...(selectedTags.length > 0
          ? { tags: selectedTags }
          : {}),

        // Omit participantLimit for unlimited lobbies.
        ...participantLimitPayload(formData.participantLimit),
      }

      // The backend identifies the host from the JWT.
      const response = await apiFetch('/lobbies', {
        method: 'POST',
        token,
        body: JSON.stringify(lobbyData),
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error(
            'Your login session has expired. Please sign in again.',
          )
        }

        const message = Array.isArray(data.message)
          ? data.message.join(', ')
          : data.message

        throw new Error(message || 'Unable to publish lobby.')
      }

      completePublish()

      // Lobby was successfully created in PostgreSQL.
      setStatusMessage('Lobby published successfully.')

      // Return to the lobby feed, which fetches real database records.
      navigate('/lobby')
    } catch (error) {
      setStatusMessage(
        error instanceof Error
          ? error.message
          : 'Unable to publish lobby. Please try again.',
      )
    } finally {
      setIsPublishing(false)
    }
  }

  function handleDelete() {
    if (!discard()) return
    setErrors({})
  }

  return (
    <div className="create-lobby-wrapper create-post-wrapper page-enter">
      <DraftNavigationDialog blocker={navigationBlocker} />
      <form className="create-lobby-page create-post-page create-lobby-editor-page" onSubmit={handlePublish}>
        <header className="create-post-header">
          <button
            className="back-button create-post-back-button"
            type="button"
            aria-label={fromDrafts ? 'Back to My Drafts' : backPath.startsWith('/my-content?') ? 'Back to My Content' : 'Back to Lobby'}
            onClick={() => navigate(backPath)}
          >
            <ArrowLeft size={28} strokeWidth={2.2} aria-hidden="true" />
          </button>
          <div className="create-post-title-main">
            <label className="sr-only" htmlFor="lobby-name">Lobby name</label>
            <input
              className="create-title-input"
              id="lobby-name"
              type="text"
              placeholder="Lobby name"
              value={formData.lobbyName}
              maxLength={maxLobbyNameLength}
              aria-describedby={errors.lobbyName ? 'lobby-name-error' : undefined}
              aria-invalid={Boolean(errors.lobbyName)}
              onChange={(event) => updateField('lobbyName', event.target.value)}
            />
            {errors.lobbyName && <div className="field-error" id="lobby-name-error" role="alert">{errors.lobbyName}</div>}
          </div>
          <div className="create-post-channel-control">
            <label className="sr-only" htmlFor="lobby-game">Game (optional)</label>
            <GameSelect
              id="lobby-game"
              value={formData.game}
              invalid={Boolean(errors.game)}
              describedBy={errors.game ? 'lobby-game-error' : undefined}
              onChange={changeGame}
            />
          </div>
          <Link className="editor-drafts-link" to="/my-content?tab=drafts">
            <FilePenLine size={17} aria-hidden="true" />
            My Drafts
          </Link>
        </header>

        {errors.game && <div className="field-error" id="lobby-game-error" role="alert">{errors.game}</div>}

        <div className="create-form-group create-post-content-group">
          <label
            className="sr-only"
            htmlFor="lobby-details"
          >
            Description (optional)
          </label>

          <textarea
            className="create-post-content-input"
            id="lobby-details"
            placeholder="Description (optional)"
            maxLength={maxDetailsLength}
            value={formData.details}
            aria-describedby={
              errors.details ? 'lobby-details-error' : undefined
            }
            aria-invalid={Boolean(errors.details)}
            onChange={(event) =>
              updateField('details', event.target.value)
            }
          />

          {errors.details ? (
            <div
              className="field-error"
              id="lobby-details-error"
            >
              {errors.details}
            </div>
          ) : null}
        </div>

        <section className="create-lobby-settings-panel" aria-label="Lobby settings">
          <div className="create-form-group create-settings-section">
            <label className="create-label" htmlFor="participant-limit">Max players</label>
            <select
              className="game-select"
              id="participant-limit"
              value={formData.participantLimit}
              aria-invalid={Boolean(errors.participantLimit)}
              aria-describedby={errors.participantLimit ? 'participant-limit-error' : undefined}
              onChange={(event) => updateField('participantLimit', event.target.value === 'unlimited' ? 'unlimited' : Number(event.target.value))}
            >
              {[20, 50, 100].includes(formData.participantLimit) && (
                <option value={formData.participantLimit}>{formData.participantLimit}</option>
              )}
              {participantLimitOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            {errors.participantLimit && (
              <div className="field-error" id="participant-limit-error">{errors.participantLimit}</div>
            )}
          </div>

          <div className="create-form-group create-settings-section">
            <label className="create-label" htmlFor="visibility">Visibility</label>
            <select
              className="game-select"
              id="visibility"
              value={formData.visibility}
              aria-invalid={Boolean(errors.visibility)}
              aria-describedby={errors.visibility ? 'visibility-error' : undefined}
              onChange={(event) => updateField('visibility', event.target.value)}
            >
              {visibilityOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            {errors.visibility && (
              <div className="field-error" id="visibility-error">{errors.visibility}</div>
            )}
          </div>

          <div className="create-form-group create-settings-section create-lobby-tags">
            <span className="create-label">Tags</span>

            <div
              className="tag-row"
              aria-describedby={
                errors.tags ? 'tags-error' : undefined
              }
              aria-label="Choose Tags"
            >
              {tagOptions.map((tag) => (
                <button
                  className={`mini-chip ${
                    formData.tags.includes(tag)
                      ? 'mini-chip-dark'
                      : ''
                  }`}
                  key={tag}
                  type="button"
                  aria-pressed={formData.tags.includes(tag)}
                  onClick={() => toggleTag(tag)}
                >
                  {formData.tags.includes(tag) ? '▽ ' : ''}
                  {tag}
                </button>
              ))}
            </div>

            {errors.tags ? (
              <div className="field-error" id="tags-error">
                {errors.tags}
              </div>
            ) : null}
          </div>
        </section>

        <details className="create-lobby-more-options">
          <summary className="create-lobby-options-summary"><span>More options</span></summary>
          <div className="create-lobby-optional-settings">
            <div className="create-form-group create-settings-section">
              <span className="create-label">Skill level</span>
              <div className="tag-row" aria-label="Skill level">
                <button
                  className={`mini-chip ${formData.skillLevel === '' ? 'mini-chip-dark' : ''}`}
                  type="button"
                  aria-pressed={formData.skillLevel === ''}
                  onClick={() => updateField('skillLevel', '')}
                >
                  {formData.skillLevel === '' ? '▽ ' : ''}Any skill
                </button>
                {experienceLevels.map((level) => (
                  <button
                    className={`mini-chip ${formData.skillLevel === level ? 'mini-chip-dark' : ''}`}
                    key={level}
                    type="button"
                    aria-pressed={formData.skillLevel === level}
                    onClick={() => updateField('skillLevel', level)}
                  >
                    {formData.skillLevel === level ? '▽ ' : ''}
                    {level}
                  </button>
                ))}
              </div>
            </div>

            {rolesForGame(formData.game).length > 0 ? (
              <div className="create-form-group create-settings-section">
                <span className="create-label">
                  Roles needed <span>(optional)</span>
                </span>
                <div className="tag-row" aria-label="Roles needed">
                  {rolesForGame(formData.game).map((role) => (
                    <button
                      className={`mini-chip ${formData.neededRoles.includes(role) ? 'mini-chip-dark' : ''}`}
                      key={role}
                      type="button"
                      aria-pressed={formData.neededRoles.includes(role)}
                      onClick={() => toggleNeededRole(role)}
                    >
                      {formData.neededRoles.includes(role) ? '▽ ' : ''}
                      {role}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </details>

        <div className="create-actions create-post-actions">
          {hasSavedDraft && (
            <button
              className="footer-action footer-delete"
              type="button"
              onClick={handleDelete}
              disabled={isPublishing}
            >
              Delete draft
            </button>
          )}
          <button
            className="footer-action footer-save"
            type="button"
            onClick={handleSave}
            disabled={isPublishing || blocked}
          >
            Save Draft
          </button>

          <button
            className="footer-action footer-publish"
            type="submit"
            disabled={isPublishing || blocked}
          >
            {isPublishing ? 'Creating...' : 'Create Lobby'}
          </button>
        </div>

        <div
          className="create-status"
          aria-atomic="true"
          aria-live="polite"
          role={statusMessage.includes('Unable') ? 'alert' : 'status'}
        >
          {statusMessage}
        </div>
      </form>
    </div>
  )
}

export default CreateLobby
