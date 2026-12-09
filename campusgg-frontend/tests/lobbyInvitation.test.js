import test from 'node:test'
import assert from 'node:assert/strict'
import { invitationStatus, remainingInvitationMinutes } from '../src/utils/lobbyInvitation.js'
import { sendLobbyInvitation, acceptLobbyInvitation } from '../src/api/lobbyInvitations.js'

test('invitation status and one-hour expiration boundary', () => {
  const expiry = Date.parse('2026-12-02T13:00:00Z')
  const invitation = { expiresAt: new Date(expiry).toISOString(), acceptedAt: null }
  assert.equal(invitationStatus(invitation, expiry - 1), 'pending')
  assert.equal(invitationStatus(invitation, expiry), 'expired')
  assert.equal(invitationStatus({ ...invitation, acceptedAt: new Date(expiry - 1).toISOString() }, expiry), 'accepted')
  assert.equal(remainingInvitationMinutes(invitation, expiry - 3600000), 60)
})

test('invitation APIs send authenticated POSTs to recipient-specific routes', async () => {
  const calls = []
  const fetchImpl = async (url, options) => { calls.push({ url, options }); return { ok: true, json: async () => ({}) } }
  await sendLobbyInvitation('token', 'friend', 'lobby', { fetchImpl })
  await acceptLobbyInvitation('token', 'lobby', 'message', { fetchImpl })
  await acceptLobbyInvitation('token', 'lobby', 'message', { fetchImpl, confirmation: { currentLobbyId: 'old', currentLobbyName: 'Old', consequence: 'transfer' } })
  assert.ok(calls[2].url.endsWith('/lobbies/lobby/invitations/message/switch'))
  assert.deepEqual(JSON.parse(calls[2].options.body), { currentLobbyId: 'old', consequence: 'transfer' })
  assert.ok(calls[0].url.endsWith('/direct-messages/friend/invite'))
  assert.deepEqual(JSON.parse(calls[0].options.body), { lobbyId: 'lobby' })
  assert.ok(calls[1].url.endsWith('/lobbies/lobby/invitations/message/accept'))
  for (const call of calls) { assert.equal(call.options.method, 'POST'); assert.equal(call.options.headers.Authorization, 'Bearer token') }
})
