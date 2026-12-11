export const maxLobbyNameLength = 60
export const maxDetailsLength = 500

export function validateLobbyForm(formData) {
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
