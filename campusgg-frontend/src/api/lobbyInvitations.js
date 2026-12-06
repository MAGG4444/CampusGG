import { request } from './request.js'

export function sendLobbyInvitation(token, friendId, lobbyId, options = {}) {
  return request(`/direct-messages/${encodeURIComponent(friendId)}/invite`, {
    ...options, token, method: 'POST', body: JSON.stringify({ lobbyId }),
  })
}

export function acceptLobbyInvitation(token, lobbyId, messageId, options = {}) {
  return request(`/lobbies/${encodeURIComponent(lobbyId)}/invitations/${encodeURIComponent(messageId)}/accept`, {
    ...options, token, method: 'POST',
  })
}
