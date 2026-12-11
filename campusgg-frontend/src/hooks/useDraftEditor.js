import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useBlocker, useLocation, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { useNotifications } from '../components/notifications/useNotifications.js'
import { deleteDraft, draftDefaults, getDraft, saveDraft } from '../utils/draftStorage.js'
import { createDraftNavigationGuard } from '../utils/draftNavigation.js'
import { retainPostMedia } from '../api/forumMedia.js'
import { releaseUnusedDraftMedia } from '../utils/postDraftMedia.js'

function loadEditor(userId, type, id, initialValues) {
  let formData = initialValues && id === null
    ? { ...draftDefaults[type], ...initialValues }
    : draftDefaults[type]
  let statusMessage = ''
  let blocked = false
  if (id !== null) {
    try {
      formData = getDraft(userId, id, type).formData
      statusMessage = 'Draft restored. Continue editing below.'
    } catch {
      blocked = true
      statusMessage = 'Unable to restore this draft. Open My Drafts or start a new draft.'
    }
  }
  return { userId, type, id, requestedId: id, formData, savedData: JSON.stringify(formData), statusMessage, blocked }
}

export function useDraftEditor(type, isPublishing, initialValues) {
  const { user, token } = useAuth()
  const { addNotification } = useNotifications()
  const userId = user?.id
  const { state: navigationState } = useLocation()
  const [params, setParams] = useSearchParams()
  const requestedId = params.get('draftId')
  const [editor, setEditor] = useState(() => loadEditor(userId, type, requestedId, initialValues))
  const published = useRef(false)
  const mediaSave = useRef(null)
  const [savingMedia, setSavingMedia] = useState(false)
  const [navigationGuard] = useState(createDraftNavigationGuard)

  // Reset synchronously on account/URL changes, before a stale form can be saved.
  if (editor.userId !== userId || editor.type !== type) {
    setEditor(loadEditor(userId, type, requestedId, initialValues))
  } else if (editor.requestedId !== requestedId) {
    // Router navigation can commit after the local save/delete state update.
    setEditor(editor.id === requestedId
      ? { ...editor, requestedId }
      : loadEditor(userId, type, requestedId, initialValues))
  }

  const { id, formData, savedData, statusMessage, blocked } = editor
  const dirty = JSON.stringify(formData) !== savedData
  useLayoutEffect(() => () => { mediaSave.current = null }, [requestedId, type, userId])
  const navigationBlocker = useBlocker(useCallback((navigation) => (
    navigationGuard.shouldBlock(dirty, published.current, navigation)
  ), [dirty, navigationGuard]))
  const setStatusMessage = useCallback((message) => {
    setEditor((current) => ({ ...current, statusMessage: message }))
  }, [])
  const setFormData = useCallback((update) => {
    setEditor((current) => ({
      ...current,
      formData: typeof update === 'function' ? update(current.formData) : update,
    }))
  }, [])

  const persist = useCallback((automatic = false, afterSave) => {
    if (blocked || published.current || mediaSave.current) return false
    const previousMedia = JSON.parse(savedData).media || []
    const currentMedia = formData.media || []
    const added = currentMedia.filter(item => !previousMedia.some(old => old.id === item.id))
    function write() {
      try {
        const draft = saveDraft(userId, type, formData, id)
        releaseUnusedDraftMedia(previousMedia.filter(old => !currentMedia.some(item => item.id === old.id)), userId, token)
        setEditor((current) => ({
          ...current, id: draft.id, savedData: JSON.stringify(draft.formData),
          statusMessage: automatic ? 'Draft automatically saved locally in this browser.' : 'Draft saved locally in this browser.',
        }))
        navigationGuard.allowDraftNavigation(() => {
          if (id === null) {
            setParams((current) => {
              current.set('draftId', draft.id)
              return current
            }, { replace: true, state: navigationState })
          }
          afterSave?.()
        })
        return true
      } catch {
        setStatusMessage(userId
          ? 'Unable to save draft. Your changes are still in this form; please try again.'
          : 'Please sign in to save drafts.')
        return false
      }
    }
    if (!added.length) return write()
    const operation = {}
    mediaSave.current = operation
    setSavingMedia(true)
    return Promise.allSettled(added.map(item => retainPostMedia(item.id, token))).then(results => {
      if (results.some(result => result.status === 'rejected')) {
        if (mediaSave.current === operation) setStatusMessage('Unable to save the attachments. Save the draft again to retry.')
        return false
      }
      if (mediaSave.current === operation) return write()
      releaseUnusedDraftMedia(added, userId, token)
      return false
    }).finally(() => {
      if (mediaSave.current === operation) mediaSave.current = null
      setSavingMedia(false)
    })
  }, [blocked, userId, token, type, formData, savedData, id, setParams, setStatusMessage, navigationGuard, navigationState])

  useEffect(() => {
    if (!id || !dirty || isPublishing || blocked || navigationBlocker.state !== 'unblocked') return
    const timer = window.setTimeout(() => persist(true), 800)
    return () => window.clearTimeout(timer)
  }, [id, dirty, isPublishing, blocked, persist, navigationBlocker.state])

  useEffect(() => {
    if (!dirty) return
    function beforeUnload(event) {
      if (published.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
    }
  }, [dirty])

  function discard() {
    if (!window.confirm('Delete this draft and clear this form? This cannot be undone.')) return false
    try {
      if (id !== null) deleteDraft(userId, id)
      releaseUnusedDraftMedia([...(JSON.parse(savedData).media || []), ...(formData.media || [])], userId, token)
      setEditor({ ...loadEditor(userId, type, null, initialValues), requestedId,
        statusMessage: 'Draft deleted. The form is now empty.' })
      navigationGuard.allowDraftNavigation(() => setParams((current) => {
        current.delete('draftId')
        return current
      }, { replace: true, state: navigationState }))
      return true
    } catch {
      setStatusMessage('Unable to delete draft. Your draft and form have been kept.')
      return false
    }
  }

  // Cleanup failure must never turn a successful backend publish into a retryable publish error.
  function completePublish() {
    published.current = true
    try {
      if (id !== null) deleteDraft(userId, id)
      releaseUnusedDraftMedia((JSON.parse(savedData).media || []).filter(old =>
        !formData.media?.some(item => item.id === old.id)), userId, token)
    } catch {
      addNotification({ type: 'warning', title: 'Published; draft cleanup failed', message: 'Published successfully, but the local draft could not be removed. Delete it from My Drafts; do not publish it again.' })
    }
  }

  return { formData, setFormData, statusMessage, setStatusMessage, blocked, savingMedia,
    hasSavedDraft: id !== null,
    save: () => persist(), saveAndNavigate: (navigate) => persist(false, navigate),
    discard, completePublish, navigationBlocker }
}
