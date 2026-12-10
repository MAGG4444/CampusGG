import test from 'node:test'
import assert from 'node:assert/strict'
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { createServer } from 'vite'

test('Steam activity keeps recent games separate and shows achievements only for the selected game', async () => {
  const originalFetch = globalThis.fetch
  const originalAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const server = await createServer({ envDir: false, server: { middlewareMode: true, ws: false }, appType: 'custom' })
  let renderer
  try {
    const { default: SteamActivity } = await server.ssrLoadModule('/src/components/SteamActivity.jsx')
    const recentGame = { appId: 620, name: 'Portal 2', playtime2WeeksMinutes: 42 }
    const favorite = { appId: 413150, name: 'Stardew Valley', playtimeForeverMinutes: 600 }
    const achievementRequests = []
    let activity = {
      presenceStatus: 'VISIBLE', currentGame: { appId: 440, name: 'Team Fortress 2' }, recentGames: [recentGame],
    }
    globalThis.fetch = async (url, { signal }) => {
      if (url.endsWith('/steam/activity')) return Response.json(activity)
      return new Promise(resolve => achievementRequests.push({ url, signal, resolve }))
    }
    const render = version => React.createElement(SteamActivity, {
      token: 'token', stats: { topGames: [favorite, recentGame] }, refreshVersion: version,
    })
    const text = () => JSON.stringify(renderer.toJSON())
    await act(async () => { renderer = TestRenderer.create(render(0)) })
    const clickGame = name => act(async () => {
      const game = renderer.root.findByProps({ 'aria-label': `View game details for ${name}` })
      game.props.onClick({ currentTarget: { focus() {} } })
    })
    const changeShelf = label => act(async () => {
      const button = renderer.root.findAllByType('button').find(item => item.children[0] === label)
      button.props.onClick()
    })
    const detail = () => renderer.root.findByProps({ className: 'steam-game-detail' })
    assert.equal(detail().props.hidden, true)
    assert.match(text(), /42 min/)
    assert.equal(achievementRequests.length, 0)
    await clickGame('Portal 2')
    assert.equal(detail().props.hidden, false)
    assert.ok(achievementRequests[0].url.endsWith('/steam/achievements/620'))
    await changeShelf('Most played')
    assert.equal(detail().props.hidden, true)
    assert.ok(achievementRequests[0].signal.aborted)
    assert.equal(achievementRequests.length, 1)
    await clickGame('Stardew Valley')
    assert.match(text(), /10 hrs/)
    assert.ok(achievementRequests[1].url.endsWith('/steam/achievements/413150'))
    await act(async () => {
      achievementRequests[1].resolve(Response.json({
        status: 'OK', unlocked: 1, total: 9, recent: [{ name: 'Greenhorn', unlockedAt: null }],
      }))
      achievementRequests[0].resolve(Response.json({ status: 'UNAVAILABLE' }))
    })
    assert.equal(renderer.root.findByType('progress').props.value, 1)
    assert.equal(renderer.root.findByType('progress').props.max, 9)
    assert.match(text(), /Greenhorn/)

    activity = { presenceStatus: 'UNAVAILABLE', currentGame: null, recentGames: null }
    await act(async () => { renderer.update(render(1)) })
    assert.match(text(), /Game status unavailable/)
    await act(async () => {
      achievementRequests[2].resolve(Response.json({ status: 'UNSUPPORTED' }))
    })
    assert.match(text(), /no Steam achievements/)
    assert.equal(renderer.root.findAllByType('progress').length, 0)
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Close game details' }).props.onClick())
    assert.equal(detail().props.hidden, true)
    await changeShelf('Recent')
    assert.match(text(), /Recent games are unavailable/)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    globalThis.fetch = originalFetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = originalAct
    await server.close()
  }
})
