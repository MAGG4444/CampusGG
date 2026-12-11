import test from 'node:test'
import assert from 'node:assert/strict'
import { groupInviteFriends } from '../src/utils/lobbyInvites.js'

const [alex, blair, casey, drew, ellis, frankie] = [
  ['alex', 'Alexander'], ['blair', 'Blair'], ['casey', 'Casey'],
  ['drew', 'Drew'], ['ellis', 'Ellis'], ['frankie', 'Frankie'],
].map(([id, name]) => ({ id, name, username: `${id}99` }))
const friends = [alex, blair, casey, drew, ellis, frankie]
const chats = (...ids) => ids.map(id => ({ id, lastMessage: 'Hello!' }))

test('three eligible friends lead in conversation order, ignoring members, nonfriends and repeated chats', () => {
  const conversations = chats('ellis', 'former-friend', 'drew', 'drew', 'frankie', 'alex', 'blair')
  assert.deepEqual(groupInviteFriends(friends, conversations, [ellis]), {
    recent: [drew, frankie, alex],
    others: [blair, casey],
  })
})

test('only actual conversations count toward recent friends', () => {
  const conversations = [{ id: 'alex', messages: [] }, ...chats('casey')]
  assert.deepEqual(groupInviteFriends(friends, conversations, []), {
    recent: [casey],
    others: [alex, blair, drew, ellis, frankie],
  })
  assert.deepEqual(groupInviteFriends(friends, [], []), { recent: [], others: friends })
})

test('search matches names and handles without promoting an older conversation', () => {
  const conversations = chats('drew', 'ellis', 'frankie', 'alex')
  for (const search of [' Alexander ', '@ALEX99']) {
    assert.deepEqual(groupInviteFriends(friends, conversations, [], search), {
      recent: [], others: [alex],
    })
  }
  assert.deepEqual(groupInviteFriends(friends, conversations, [], 'ellis'), {
    recent: [ellis], others: [],
  })
})
