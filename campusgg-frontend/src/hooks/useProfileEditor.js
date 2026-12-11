import { useCallback, useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { profileValues, validateProfile } from '../utils/profile.js'

export function useProfileEditor(user, updateProfile) {
  const [editing, setEditing] = useState(false)
  const [activeSection, setActiveSection] = useState('basic')
  const [values, setValues] = useState(() => profileValues(user))
  const [isSaving, setIsSaving] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const saving = useRef(false)
  const allowLeave = useRef(false)
  const dirty = editing && JSON.stringify(values) !== JSON.stringify(profileValues(user))
  const errors = validateProfile(values)
  const blocker = useBlocker(useCallback(({ currentLocation, nextLocation }) => (
    dirty && !allowLeave.current && (
      currentLocation.pathname !== nextLocation.pathname
      || currentLocation.search !== nextLocation.search
    )
  ), [dirty]))

  useEffect(() => {
    if (!dirty) return
    const warn = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function begin() {
    allowLeave.current = false
    setValues(profileValues(user))
    setFeedback(null)
    setActiveSection('basic')
    setEditing(true)
  }

  function discard() {
    if (saving.current) return false
    allowLeave.current = true
    setEditing(false)
    setValues(profileValues(user))
    setFeedback(null)
    return true
  }

  function change(field, value) {
    setValues((current) => ({ ...current, [field]: value }))
    setFeedback(null)
  }

  function addGame(name) {
    const game = name.trim()
    const next = [
      ...values.gamingProfiles,
      { game, preferredRoles: [], experienceLevel: 'Beginner' },
    ]
    const error = validateProfile({ ...values, gamingProfiles: next }).gamingProfiles
    if (error) return error
    change('gamingProfiles', next)
  }

  function removeGame(game) {
    setValues((current) => ({
      ...current,
      gamingProfiles: current.gamingProfiles.filter(
        (profile) => profile.game.toLowerCase() !== game.toLowerCase(),
      ),
    }))
    setFeedback(null)
  }

  function toggleRole(game, role) {
    setValues((current) => {
      const gamingProfiles = current.gamingProfiles.map((profile) => {
        if (profile.game.toLowerCase() !== game.toLowerCase()) return profile
        const selected = profile.preferredRoles.includes(role)
        return {
          ...profile,
          preferredRoles: selected
            ? profile.preferredRoles.filter((item) => item !== role)
            : [...profile.preferredRoles, role],
        }
      })
      return { ...current, gamingProfiles }
    })
    setFeedback(null)
  }

  function changeExperience(game, experienceLevel) {
    setValues((current) => ({
      ...current,
      gamingProfiles: current.gamingProfiles.map((profile) => (
        profile.game.toLowerCase() === game.toLowerCase()
          ? { ...profile, experienceLevel }
          : profile
      )),
    }))
    setFeedback(null)
  }

  async function save(event) {
    event.preventDefault()
    if (saving.current) return
    if (Object.keys(errors).length) {
      setActiveSection(errors.gamingProfiles ? 'gaming' : 'basic')
      setFeedback({
        type: 'error',
        message: 'Correct the highlighted fields before saving.',
      })
      return
    }
    saving.current = true
    setIsSaving(true)
    setFeedback(null)
    try {
      await updateProfile(values)
      allowLeave.current = true
      setEditing(false)
      setFeedback({ type: 'success', message: 'Profile updated successfully.' })
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error
          ? error.message
          : 'Unable to save profile. Please try again.',
      })
    } finally {
      saving.current = false
      setIsSaving(false)
    }
  }

  return {
    editing,
    dirty,
    activeSection,
    setActiveSection,
    values,
    errors,
    isSaving,
    feedback,
    blocker,
    begin,
    discard,
    change,
    addGame,
    removeGame,
    toggleRole,
    changeExperience,
    save,
  }
}
