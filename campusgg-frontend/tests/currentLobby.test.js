import test from 'node:test'
import assert from 'node:assert/strict'
import { attemptLobbyJoin, currentLobbyFromFeed } from '../src/utils/currentLobby.js'

test('current lobby is selected independently of feed filters and disappears on deletion', () => {
  const lobbies = [{ id: 'one', lobbyName: 'Squad', game: 'Valorant' }, { id: 'two', game: 'CS2' }]
  const role = id => id === 'one' ? 'host' : null
  assert.deepEqual(currentLobbyFromFeed(['one'], role, lobbies), { ...lobbies[0], role: 'host' })
  assert.equal(currentLobbyFromFeed([], role, lobbies), null)
  assert.equal(currentLobbyFromFeed(['one'], role, [lobbies[1]]), null)
})

test('direct join returns the current departure warning and targets the same room on confirmation', async () => {
  const confirmation = { currentLobbyId: 'one', currentLobbyName: 'Source', destinationName: 'Target', consequence: 'transfer' }
  const updated = { ...confirmation, consequence: 'close' }
  const requests = []
  const lobby = { id: 'two' }
  const signal = new AbortController().signal
  const joinLobby = async (id, requestSignal, consent) => {
    assert.equal(requestSignal, signal)
    requests.push([id, consent])
    if (consent !== updated) throw Object.assign(new Error('Confirm switch'), { status: 409, data: { confirmation: consent ? updated : confirmation } })
  }
  assert.equal(await attemptLobbyJoin({ lobby, joinLobby, signal }), confirmation)
  assert.equal(await attemptLobbyJoin({ lobby, joinLobby, signal, confirmation }), updated)
  assert.equal(await attemptLobbyJoin({ lobby, joinLobby, signal, confirmation: updated }), null)
  assert.deepEqual(requests, [['two', undefined], ['two', confirmation], ['two', updated]])
})

test('an already joined target can open while full or missing rooms keep their errors', async () => {
  const lobby = { id: 'two' }
  for (const [status, message] of [[409, 'Lobby full'], [404, 'Lobby missing']]) {
    const joinLobby = async () => { throw Object.assign(new Error(message), { status }) }
    await assert.rejects(attemptLobbyJoin({ lobby, joinLobby }), { message })
  }
  const joinLobby = async () => { throw Object.assign(new Error('Already joined'), { status: 409, data: { code: 'ALREADY_IN_TARGET_LOBBY' } }) }
  assert.equal(await attemptLobbyJoin({ lobby, joinLobby }), null)
})

test('an aborted join cannot start a request or show stale confirmation', async () => {
  const controller = new AbortController()
  const options = { lobby: { id: 'two' }, signal: controller.signal, joinLobby: () => {
    controller.abort()
    throw Object.assign(new Error('Stale request'), { status: 409, data: { confirmation: {} } })
  } }
  await assert.rejects(attemptLobbyJoin(options), { name: 'AbortError' })
  await assert.rejects(attemptLobbyJoin({ ...options, joinLobby: () => assert.fail() }), { name: 'AbortError' })
})
