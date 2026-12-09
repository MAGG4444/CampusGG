import { apiFetch } from '../api/request.js'
import { draftEditorReturnTo } from '../utils/myContentNavigation.js'
import { useRef, useState } from 'react'
import { ArrowLeft, FilePenLine } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { useDraftEditor } from '../hooks/useDraftEditor.js'
import DraftNavigationDialog from '../components/DraftNavigationDialog.jsx'
import ConfirmationModal from '../components/ConfirmationModal.jsx'
import LobbyFormFields from '../components/LobbyFormFields.jsx'
import { validateLobbyForm } from '../utils/lobbyForm.js'
import './CreateLobby.css'
import './CreatePost.css'
import { participantLimitPayload } from '../utils/lobbyCapacity.js'
import {
  canonicalGameName,
  rolesForGame,
} from '../utils/profile.js'

const departureMessages = {
  leave: 'You can return to that lobby or leave it to create this one.',
  transfer: 'If you leave to create this lobby, host ownership will transfer to another member.',
  close: 'You’re the last member. Creating this lobby will close your current lobby and delete its chat history.',
}

function CreateLobby() {
  const navigate = useNavigate()
  const location = useLocation()
  // Saving a new draft adds draftId to the URL without changing its entry point.
  const [backPath] = useState(() => draftEditorReturnTo(location, '/lobby'))
  const fromDrafts = backPath === '/my-content?tab=drafts'
  const { token } = useAuth()

  const [errors, setErrors] = useState({})
  const [isPublishing, setIsPublishing] = useState(false)
  const publishPending = useRef(false)
  const publishButton = useRef(null)
  const [activeLobby, setActiveLobby] = useState(null)
  const [dialogError, setDialogError] = useState('')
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
    hasSavedDraft, save: handleSave, saveAndNavigate, discard, completePublish,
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

  async function publishLobby(confirmation) {
    if (blocked || publishPending.current) return

    const validationErrors = validateLobbyForm(formData)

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
    setDialogError('')
    publishPending.current = true
    setIsPublishing(true)

    try {
      // "All Categories" is a UI option, not an actual lobby tag.
      const selectedTags = formData.tags.filter(
        (tag) => tag !== 'All Categories',
      )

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
        ...(confirmation ? { confirmation } : {}),
      }

      // The backend identifies the host from the JWT.
      const response = await apiFetch('/lobbies', {
        method: 'POST',
        token,
        body: JSON.stringify(lobbyData),
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        const conflict = data?.confirmation
        if (response.status === 409 && typeof conflict?.currentLobbyId === 'string'
          && typeof conflict.currentLobbyName === 'string'
          && Object.hasOwn(departureMessages, conflict.consequence)) {
          setActiveLobby({ ...conflict, returnFocus: publishButton.current })
          return
        }
        if (response.status === 409 && data?.code === 'LOBBY_MEMBERSHIP_CHANGED') {
          setActiveLobby(null)
          setStatusMessage(data.message)
          return
        }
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

      setStatusMessage('Lobby published successfully.')
      navigate('/lobby')
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : 'Unable to publish lobby. Please try again.'
      if (confirmation) setDialogError(message)
      else setStatusMessage(message)
    } finally {
      publishPending.current = false
      setIsPublishing(false)
    }
  }

  function viewCurrentLobby() {
    if (publishPending.current) return
    if (!saveAndNavigate(() => navigate(`/lobby/${encodeURIComponent(activeLobby.currentLobbyId)}`))) {
      setDialogError('Unable to save your draft. Your changes are still in the form.')
    }
  }

  function handleDelete() {
    if (!discard()) return
    setErrors({})
  }

  return (
    <div className="create-lobby-wrapper create-post-wrapper page-enter">
      <DraftNavigationDialog blocker={navigationBlocker} />
      {activeLobby && (
        <ConfirmationModal
          title="Already in a lobby"
          message={<>You’re currently in <strong>{activeLobby.currentLobbyName}</strong>. {departureMessages[activeLobby.consequence]}</>}
          cancelLabel="Keep Editing"
          confirmLabel={activeLobby.consequence === 'close' ? 'Close & Create Lobby' : 'Leave & Create Lobby'}
          destructive={activeLobby.consequence === 'close'}
          busy={isPublishing}
          error={dialogError}
          returnFocus={activeLobby.returnFocus}
          onCancel={() => { if (!publishPending.current) setActiveLobby(null) }}
          secondaryAction={{ label: 'Save Draft & View Lobby', onClick: viewCurrentLobby }}
          onConfirm={() => publishLobby({
            currentLobbyId: activeLobby.currentLobbyId,
            consequence: activeLobby.consequence,
          })}
        />
      )}
      <form className="create-lobby-page create-post-page create-lobby-editor-page" onSubmit={(event) => {
        event.preventDefault()
        if (!activeLobby) void publishLobby()
      }}>
        <LobbyFormFields
          formData={formData} errors={errors} updateField={updateField} changeGame={changeGame}
          toggleTag={toggleTag} toggleNeededRole={toggleNeededRole}
          beforeTitle={(
            <button
              className="back-button create-post-back-button"
              type="button"
              aria-label={fromDrafts ? 'Back to My Drafts' : backPath.startsWith('/my-content?') ? 'Back to My Content' : 'Back to Lobby'}
              onClick={() => navigate(backPath)}
            >
              <ArrowLeft size={28} strokeWidth={2.2} aria-hidden="true" />
            </button>
          )}
          afterGame={(
            <Link className="editor-drafts-link" to="/my-content?tab=drafts">
              <FilePenLine size={17} aria-hidden="true" />
              My Drafts
            </Link>
          )}
        />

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
            ref={publishButton}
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
