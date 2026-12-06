import test from 'node:test'
import assert from 'node:assert/strict'
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'

test('player cards use supplied relationship state and dispatch explicit actions', async () => {
  const oldAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const server = await createServer({ envDir: false, server: { middlewareMode: true }, appType: 'custom' })
  let renderer
  try {
    const { default: FindFriends } = await server.ssrLoadModule('/src/components/FindFriends.jsx')
    const player = (id, relationship = 'none') => ({ id, name: id, username: id, relationship })
    const excluded = [player('self'), player('friend', 'friend'), player('incoming', 'incoming'), player('outgoing', 'outgoing')]
    let fail = false
    let calls = 0
    let finishAccept
    let declined = false
    const render = (count, sent = false) => {
      const eligible = Array.from({ length: count }, (_, i) => player(String(i), sent && i === 6 ? 'outgoing' : 'none'))
      const all = [...excluded, ...eligible]
      return React.createElement(MemoryRouter, null, React.createElement(FindFriends, {
        viewerId: 'self', people: all, games: ['CS2'], recentPeople: all.map(person => ({
          ...person, profileGames: ['CS2'], sharedLobby: 'Campus lobby', sharedGame: person.id === '0' ? 'Overwatch 2' : null,
          sharedSessions: 1, lastSharedAt: '2026-12-03T12:00:00Z',
        })), status: 'ready', recentStatus: 'ready',
        searchStatus: 'ready', searchPeople: eligible, playerQuery: 'qa', onPlayerQuery() {},
        incoming: [player('incoming', 'incoming')],
        onAccept: () => new Promise(resolve => { finishAccept = resolve }),
        onDecline: () => { declined = true },
        onRequest: async () => { calls++; if (fail) throw new Error('Request failed'); return true },
      }))
    }
    const sections = () => renderer.root.findAllByProps({ className: 'find-player-section' })
    const cards = section => section.findAllByType('li')
    const more = section => section.findAllByType('button').find(button => button.children.includes('Show More'))
    await act(async () => { renderer = TestRenderer.create(render(0)) })
    for (const size of [0, 6, 7, 13]) {
      await act(async () => renderer.update(render(size)))
      for (const section of sections()) {
        assert.equal(cards(section).length, Math.min(6, size))
        assert.equal(Boolean(more(section)), size > 6)
      }
    }
    const [withGame, withoutGame] = cards(sections()[1])
    const metadata = card => card.findAllByProps({ className: 'find-card-meta' }).map(row => row.children.join(''))
    const history = '1 shared lobby \u00b7 ' + new Date('2026-12-03T12:00:00Z').toLocaleDateString()
    assert.deepEqual(withGame.findByType('small').children, ['@0'])
    assert.deepEqual(metadata(withGame), ['Overwatch 2', history])
    assert.deepEqual(metadata(withoutGame), [history])
    await act(async () => more(sections()[0]).props.onClick())
    assert.deepEqual(sections().map(section => cards(section).length), [12, 6, 6])
    await act(async () => more(sections()[1]).props.onClick())
    await act(async () => more(sections()[2]).props.onClick())
    await act(async () => more(sections()[2]).props.onClick())
    assert.deepEqual(sections().map(section => cards(section).length), [12, 12, 13])
    const action = section => cards(section)[6].findByProps({ className: 'add-friend' })
    fail = true
    await act(async () => action(sections()[1]).props.onClick())
    assert.equal(action(sections()[1]).children[0], 'Add Friend')
    assert.equal(cards(sections()[1])[6].findByProps({ role: 'alert' }).children[0], 'Request failed')
    fail = false
    await act(async () => action(sections()[1]).props.onClick())
    await act(async () => renderer.update(render(13, true)))
    assert.equal(calls, 2)
    for (const section of sections()) assert.equal(action(section).children[0], 'Request Sent')
    assert.deepEqual(sections().map(section => cards(section).length), [12, 12, 13])
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Search CampusGG Players' }).props.onChange({ target: { value: 'new' } }))
    assert.deepEqual(sections().map(section => cards(section).length), [6, 12, 13])
    act(() => renderer.root.findByProps({ 'aria-label': 'Received Requests, 1 pending' }).props.onClick())
    const requestButton = label => renderer.root.findAllByType('button').find(button => button.children.includes(label))
    act(() => { void requestButton('Accept').props.onClick(); void requestButton('Decline').props.onClick() })
    assert.ok(requestButton('Decline').props.disabled)
    assert.equal(declined, false)
    await act(async () => finishAccept())
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    await server.close()
    globalThis.IS_REACT_ACT_ENVIRONMENT = oldAct
  }
})

test('suggested players can switch games and name the active game in empty and profile states', async () => {
  const oldAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const server = await createServer({ envDir: false, server: { middlewareMode: true }, appType: 'custom' })
  let renderer
  try {
    const { default: FindFriends } = await server.ssrLoadModule('/src/components/FindFriends.jsx')
    const changes = []
    const render = props => React.createElement(MemoryRouter, null, React.createElement(FindFriends, {
      people: [],
      status: 'ready',
      games: ['League of Legends', 'Dota 2'],
      selectedGame: 'League of Legends',
      onGameChange: game => changes.push(game),
      onBack() {},
      ...props,
    }))
    await act(async () => { renderer = TestRenderer.create(render()) })
    const select = () => renderer.root.findByProps({ 'aria-label': 'Suggested players game' })
    assert.equal(select().props.value, 'League of Legends')
    assert.match(JSON.stringify(renderer.toJSON()), /No compatible League of Legends players yet/)
    await act(async () => select().props.onChange({ target: { value: 'Dota 2' } }))
    assert.deepEqual(changes, ['Dota 2'])
    await act(async () => renderer.update(render({ status: 'profile', missingGame: 'Overwatch 2' })))
    const profileCopy = JSON.stringify(renderer.toJSON())
    assert.match(profileCopy, /Overwatch 2/)
    assert.match(profileCopy, /to your profile to see suggestions/)
    await act(async () => renderer.update(render({ games: ['Dota 2'], selectedGame: 'Dota 2' })))
    assert.equal(renderer.root.findAllByProps({ 'aria-label': 'Suggested players game' }).length, 0)
    assert.match(JSON.stringify(renderer.toJSON()), /find-player-game-label/)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    await server.close()
    globalThis.IS_REACT_ACT_ENVIRONMENT = oldAct
  }
})
