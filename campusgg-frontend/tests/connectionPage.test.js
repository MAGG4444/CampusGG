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

test('Friends shows the friend list and real recommendations in discovery', async () => {
  const originalFetch = globalThis.fetch
  const originalAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  globalThis.fetch = async url => ({ ok: true, json: async () => ({ items: String(url).includes('/connections') ? [] : [
    { user: { id: '1', username: 'player', displayName: 'Player One', game: 'Chess', preferredRoles: [], bio: 'Hello' }, reasons: [] },
    { user: { id: '2', username: 'other', displayName: 'Other Player', game: 'Go', preferredRoles: [] }, reasons: [] },
  ] }) })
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
    assert.ok(renderer.root.findByProps({ 'aria-label': 'Search CampusGG Players' }))
    assert.doesNotMatch(JSON.stringify(renderer.toJSON()), /Search conversations|Your conversations|Refresh Friends/)
    assert.match(JSON.stringify(renderer.toJSON()), /No friends yet/)
    assert.equal(renderer.root.findByProps({ 'aria-label': 'Jump to friends by letter' }).findAllByType('button').length, 27)
    assert.equal(renderer.root.findByProps({ 'aria-label': 'Search Friends' }).props.disabled, false)
    assert.doesNotMatch(JSON.stringify(renderer.toJSON()), /Enter at least 2 characters to search/)
    await act(async () => renderer.root.findAllByType('button').find(item => item.props['aria-label'] === 'Received Requests, 0 pending').props.onClick())
    assert.match(JSON.stringify(renderer.toJSON()), /No pending requests/)
    await act(async () => renderer.root.findAllByType('button').find(item => item.props['aria-label'] === 'Sent Requests').props.onClick())
    assert.match(JSON.stringify(renderer.toJSON()), /No pending requests/)
    await act(async () => renderer.root.findAllByType('button').find(item => item.props['aria-label'] === 'Close sent requests').props.onClick())
    await act(async () => renderer.root.findAllByProps({ className: 'find-friends-person' })[0].props.onClick())
    assert.match(JSON.stringify(renderer.toJSON()), /Hello/)
    assert.equal(renderer.root.findAllByType('button').find(button => button.children.includes('Add Friend')).props.disabled, false)
    assert.match(renderer.root.findByProps({ 'aria-label': 'Friends details' }).props.className, /connection-detail/)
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

test('discovery requests suggestions for the active profile game and refetches on switch', async () => {
  const originalFetch = globalThis.fetch
  const originalAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const urls = []
  globalThis.fetch = async url => {
    const value = String(url)
    if (value.includes('/connections')) return { ok: true, json: async () => ({ items: [] }) }
    urls.push(value)
    const game = new URL(value).searchParams.get('game')
    return { ok: true, json: async () => ({ items: [], game, needsProfile: false }) }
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
    const select = renderer.root.findByProps({ 'aria-label': 'Suggested players game' })
    await act(async () => { select.props.onChange({ target: { value: 'Dota 2' } }); await new Promise(resolve => setTimeout(resolve, 0)) })
    assert.match(urls.at(-1), /\/recommendations\/users\?game=Dota\+2&limit=20/)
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
