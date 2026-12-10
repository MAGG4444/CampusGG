import test from 'node:test'
import assert from 'node:assert/strict'
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'

async function loadConnectionsProvider(server, token) {
  const { ChatContext } = await server.ssrLoadModule('/src/context/chatContext.js')
  const { useConnectionLists } = await server.ssrLoadModule('/src/utils/useConnections.js')
  return function ConnectionsProvider({ children, revision = 0 }) {
    const connections = useConnectionLists(token, revision)
    return React.createElement(ChatContext.Provider, { value: {
      connections, friendshipRevision: revision, openConversation() {},
    } }, children)
  }
}

test('suggestions and search open a shared player profile with the appropriate friend action', async () => {
  const originalFetch = globalThis.fetch
  const originalAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const requests = []
  globalThis.fetch = async url => {
    const { pathname } = new URL(String(url))
    requests.push(pathname)
    const items = pathname === '/connections/search'
      ? [{ id: '2', username: 'other', name: 'Other Player', bio: 'Ready to queue', profileGames: ['Rocket League'], relationship: 'none' }]
      : pathname === '/recommendations/users'
        ? [{ user: { id: '1', username: 'player', displayName: 'Player One', game: 'Valorant', profileGames: ['Valorant', 'Minecraft'], preferredRoles: ['Support'], bio: 'Hello' }, reasons: ['You play the same game'] }]
        : []
    return { ok: true, json: async () => ({ items }) }
  }
  const server = await createServer({ envDir: false, server: { middlewareMode: true }, appType: 'custom' })
  let renderer
  try {
    const { default: Chat } = await server.ssrLoadModule('/src/pages/Chat.jsx')
    const { AuthContext } = await server.ssrLoadModule('/src/context/authContext.js')
    const ConnectionsProvider = await loadConnectionsProvider(server, 'token')
    await act(async () => { renderer = TestRenderer.create(React.createElement(MemoryRouter, null,
      React.createElement(AuthContext.Provider, { value: { isAuthenticated: true, token: 'token' } },
        React.createElement(ConnectionsProvider, null, React.createElement(Chat))))) })
    assert.equal(renderer.root.findAllByType('h1').length, 0)
    assert.ok(renderer.root.findByProps({ 'aria-label': 'Find friends by name or username' }))
    assert.doesNotMatch(JSON.stringify(renderer.toJSON()), /Search conversations|Your conversations|Refresh Friends/)
    assert.match(JSON.stringify(renderer.toJSON()), /No friends yet/)
    assert.equal(renderer.root.findByProps({ 'aria-label': 'Jump to friends by letter' }).findAllByType('button').length, 27)
    assert.equal(renderer.root.findByProps({ 'aria-label': 'Search Friends' }).props.disabled, false)
    assert.doesNotMatch(JSON.stringify(renderer.toJSON()), /Enter at least 2 characters to search/)
    await act(async () => renderer.root.findAllByType('button').find(item => item.props['aria-label'] === 'Received Requests, 0 pending').props.onClick())
    const requestHeadings = () => renderer.root.findByProps({ className: 'find-friends' })
      .findAll(node => node.type === 'h2' || node.type === 'h3').map(node => node.children.join(''))
    assert.deepEqual(requestHeadings(), ['Received Requests'])
    assert.match(JSON.stringify(renderer.toJSON()), /No pending requests/)
    await act(async () => renderer.root.findAllByType('button').find(item => item.props['aria-label'] === 'Sent Requests').props.onClick())
    assert.deepEqual(requestHeadings(), ['Sent Requests'])
    assert.match(JSON.stringify(renderer.toJSON()), /No pending requests/)
    await act(async () => renderer.root.findAllByType('button').find(item => item.props['aria-label'] === 'Close sent requests').props.onClick())
    await act(async () => renderer.root.findAllByProps({ className: 'find-friends-person' })[0].props.onClick())
    const profile = () => renderer.root.findByProps({ className: 'selected-friend-profile' })
    assert.deepEqual(profile().findAllByType('h3').map(heading => heading.children.join('')), ['Player One', 'Bio', 'Game Profile', 'Game services', 'Why you match'])
    assert.equal(profile().findByProps({ className: 'friend-service friend-service-status' }).findByType('small').children[0], 'Friends only')
    assert.deepEqual(profile().findAllByType('h4').map(game => game.children.at(-1)), ['Valorant', 'Minecraft'])
    const gameDetails = profile().findByProps({ className: 'friend-game-grid' }).findAllByType('details')
    assert.equal(gameDetails.length, 1)
    assert.ok(!gameDetails[0].props.open)
    assert.equal(gameDetails[0].findByType('summary').findByType('h4').children.at(-1), 'Valorant')
    assert.ok(gameDetails[0].findByType('dd').children.includes('Support'))
    assert.equal(renderer.root.findAllByType('button').find(button => button.children.includes('Add Friend')).props.disabled, false)
    assert.match(renderer.root.findByProps({ 'aria-label': 'Friends details' }).props.className, /connection-detail/)
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Back to Find Friends' }).props.onClick())
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Find friends by name or username' }).props.onChange({ target: { value: 'Other' } }))
    await act(async () => new Promise(resolve => setTimeout(resolve, 280)))
    const searchCard = renderer.root.findAllByType('button').find(button =>
      button.props.className === 'find-friends-person' && button.findAllByType('strong').some(name => name.children.includes('Other Player')))
    await act(async () => searchCard.props.onClick())
    assert.equal(profile().findByProps({ className: 'friend-identity-name' }).findByType('h3').children[0], 'Other Player')
    assert.ok(profile().findAllByType('p').some(item => item.children.includes('Ready to queue')))
    assert.equal(profile().findByType('h4').children.at(-1), 'Rocket League')
    assert.ok(!requests.some(path => path.startsWith('/steam/') || path.startsWith('/api/riot-demo/') || /^\/connections\/[^/]+\/profile$/.test(path)))
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Back to Find Friends' }).props.onClick())
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Back to friends' }).props.onClick())
    assert.match(renderer.root.findByProps({ 'aria-label': 'Friends details' }).props.className, /active-chat-panel-mobile-hidden/)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    await server.close()
    globalThis.fetch = originalFetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = originalAct
  }
})

test('suggestion errors and invalid responses never become empty success states', async () => {
  const originalFetch = globalThis.fetch
  const originalAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  let attempts = 0
  globalThis.fetch = async url => { if (String(url).includes('/connections')) return { ok: true, json: async () => ({ items: [] }) }; attempts += 1; if (attempts === 1) throw new Error('network'); return { ok: true, json: async () => ({ items: null }) } }
  const server = await createServer({ envDir: false, server: { middlewareMode: true }, appType: 'custom' })
  let renderer
  try {
    const { default: Chat } = await server.ssrLoadModule('/src/pages/Chat.jsx')
    const { AuthContext } = await server.ssrLoadModule('/src/context/authContext.js')
    const ConnectionsProvider = await loadConnectionsProvider(server, 'test-token')
    await act(async () => { renderer = TestRenderer.create(React.createElement(MemoryRouter, null, React.createElement(AuthContext.Provider, { value: { isAuthenticated: true, token: 'test-token' } }, React.createElement(ConnectionsProvider, null, React.createElement(Chat))))) })
    assert.match(renderer.root.findByProps({ role: 'alert' }).children.join(' '), /Could not load/)
    await act(async () => { renderer.root.findByProps({ role: 'alert' }).findByType('button').props.onClick(); await new Promise(resolve => setTimeout(resolve, 0)) })
    assert.match(renderer.root.findByProps({ role: 'alert' }).children.join(' '), /Could not load/)
    assert.doesNotMatch(JSON.stringify(renderer.toJSON()), /No suggested players found/)
    assert.equal(attempts, 2)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    await server.close()
    globalThis.fetch = originalFetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = originalAct
  }
})

test('switching suggested games restores cached results and ignores an older response', async () => {
  const originalFetch = globalThis.fetch
  const originalAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const urls = []
  const pending = []
  globalThis.fetch = async url => {
    const value = String(url)
    if (value.includes('/connections')) return { ok: true, json: async () => ({ items: [] }) }
    urls.push(value)
    const game = new URL(value).searchParams.get('game')
    if (urls.length > 1) await new Promise(resolve => pending.push(resolve))
    return { ok: true, json: async () => ({ items: [{ user: { id: game, username: `${game} player` } }], game }) }
  }
  const server = await createServer({ envDir: false, server: { middlewareMode: true }, appType: 'custom' })
  let renderer
  try {
    const { default: Chat } = await server.ssrLoadModule('/src/pages/Chat.jsx')
    const { AuthContext } = await server.ssrLoadModule('/src/context/authContext.js')
    const ConnectionsProvider = await loadConnectionsProvider(server, 'token')
    const user = { id: 'viewer', gamingProfiles: [{ game: 'League of Legends' }, { game: 'Dota 2' }] }
    await act(async () => { renderer = TestRenderer.create(React.createElement(MemoryRouter, null,
      React.createElement(AuthContext.Provider, { value: { isAuthenticated: true, token: 'token', user } },
        React.createElement(ConnectionsProvider, null, React.createElement(Chat))))) })
    assert.match(urls[0], /\/recommendations\/users\?game=League\+of\+Legends&limit=20/)
    const choose = game => renderer.root.findByProps({ label: 'Suggested players game' }).props.onValueChange(game)
    await act(async () => choose('Dota 2'))
    assert.match(urls.at(-1), /\/recommendations\/users\?game=Dota\+2&limit=20/)
    assert.match(JSON.stringify(renderer.toJSON()), /Looking for compatible players/)
    await act(async () => choose('League of Legends'))
    assert.match(JSON.stringify(renderer.toJSON()), /League of Legends player/)
    await act(async () => pending.shift()())
    assert.doesNotMatch(JSON.stringify(renderer.toJSON()), /Dota 2 player/)
    await act(async () => pending.shift()())
    assert.match(JSON.stringify(renderer.toJSON()), /League of Legends player/)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    await server.close()
    globalThis.fetch = originalFetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = originalAct
  }
})

test('switching friends keeps the selected identity and clears a cached profile when access is revoked', async () => {
  const originalFetch = globalThis.fetch
  const originalAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const friends = ['Ada', 'Blake'].map(name => ({ id: name, name, username: name, relationship: 'friend' }))
  const responses = new Map()
  globalThis.fetch = async url => {
    const { pathname } = new URL(url)
    if (pathname.endsWith('/profile')) return new Promise(resolve => responses.set(pathname.split('/')[2], resolve))
    return { ok: true, json: async () => ({ items: pathname === '/connections' ? friends : [] }) }
  }
  const server = await createServer({ envDir: false, server: { middlewareMode: true }, appType: 'custom' })
  let renderer
  try {
    const { default: Chat } = await server.ssrLoadModule('/src/pages/Chat.jsx')
    const { AuthContext } = await server.ssrLoadModule('/src/context/authContext.js')
    const ConnectionsProvider = await loadConnectionsProvider(server, 'token')
    await act(async () => { renderer = TestRenderer.create(React.createElement(MemoryRouter, null,
      React.createElement(AuthContext.Provider, { value: { isAuthenticated: true, token: 'token' } },
        React.createElement(ConnectionsProvider, null, React.createElement(Chat))))) })
    const pick = friend => renderer.root.findByProps({ 'aria-label': 'Friends list' }).findAllByType('button')
      .find(button => button.findByType('strong').children[0] === friend.name).props.onClick()
    const complete = friend => responses.get(friend.id)({
      ok: true, json: async () => ({ ...friend, universityName: friend.name + ' University', total: 3, steamLinked: false }),
    })
    const view = () => JSON.stringify(renderer.toJSON())
    await act(async () => pick(friends[0]))
    await act(async () => pick(friends[1]))
    await act(async () => complete(friends[1]))
    await act(async () => complete(friends[0]))
    assert.match(view(), /Blake University/)
    assert.doesNotMatch(view(), /Ada University/)
    await act(async () => pick(friends[0]))
    assert.doesNotMatch(view(), /Blake University/)
    await act(async () => pick(friends[1]))
    assert.match(view(), /Blake University/)
    await act(async () => responses.get('Blake')({ ok: false, status: 403, json: async () => ({ message: 'Friend access ended.' }) }))
    assert.match(view(), /Friend access ended/)
    assert.doesNotMatch(view(), /Blake University/)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    await server.close()
    globalThis.fetch = originalFetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = originalAct
  }
})

test('incoming requests move from Find Friends to the inbox when discovery opens', async () => {
  const oldFetch = globalThis.fetch
  const oldAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const friend = { id: 'friend', username: 'friend', name: 'Existing Friend', relationship: 'friend' }
  const requester = { id: 'requester', username: 'requester', name: 'New Requester', relationship: 'incoming' }
  let incoming = []
  globalThis.fetch = async url => {
    const path = new URL(String(url)).pathname
    const replies = {
      '/connections': { items: [friend] },
      '/connections/incoming': { items: incoming },
      '/connections/friend/profile': { ...friend, total: 0 },
    }
    return { ok: true, json: async () => replies[path] ?? { items: [] } }
  }
  const server = await createServer({ envDir: false, server: { middlewareMode: true }, appType: 'custom' })
  let renderer
  try {
    const { default: Chat } = await server.ssrLoadModule('/src/pages/Chat.jsx')
    const { AuthContext } = await server.ssrLoadModule('/src/context/authContext.js')
    const ConnectionsProvider = await loadConnectionsProvider(server, 'token')
    const app = revision => React.createElement(MemoryRouter, null,
      React.createElement(AuthContext.Provider, { value: { isAuthenticated: true, token: 'token' } },
        React.createElement(ConnectionsProvider, { revision }, React.createElement(Chat))))
    await act(async () => { renderer = TestRenderer.create(app(0)) })
    const friendButton = renderer.root.findAllByType('button').find(button => button.props.className === 'find-friends-person')
    await act(async () => friendButton.props.onClick())
    incoming = [requester]
    await act(async () => renderer.update(app(1)))
    const profileEntry = renderer.root.findByProps({ className: 'connection-icon-button friend-profile-discovery' })
    assert.equal(profileEntry.props['aria-label'], 'Find Friends, 1 pending friend request')
    assert.equal(profileEntry.findAllByType('span').find(span => span.props.className === 'request-count').children[0], '1')
    await act(async () => profileEntry.props.onClick())
    const inbox = renderer.root.findByProps({ 'aria-label': 'Received Requests, 1 pending' })
    assert.ok(inbox)
    assert.equal(renderer.root.findAllByProps({ 'aria-label': 'Find Friends, 1 pending friend request' }).length, 0)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    await server.close()
    globalThis.fetch = oldFetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = oldAct
  }
})
