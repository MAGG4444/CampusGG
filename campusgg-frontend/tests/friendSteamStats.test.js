import test from 'node:test'
import assert from 'node:assert/strict'
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { createServer } from 'vite'

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const tick = () => new Promise(resolve => setTimeout(resolve, 0))

test('friend Steam stats render games and hide when unavailable', async () => {
  const originalFetch = globalThis.fetch
  const originalAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const server = await createServer({
    envDir: false,
    server: { middlewareMode: true },
    appType: 'custom',
  })
  let renderer
  try {
    const { default: FriendSteamStats } = await server.ssrLoadModule(
      '/src/components/FriendSteamStats.jsx',
    )

    globalThis.fetch = async () => jsonResponse({ status: 'NOT_LINKED' })
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(FriendSteamStats, {
        token: 'secret-token',
        userId: 'friend-id',
      }))
      await tick()
    })
    assert.equal(renderer.toJSON(), null)
    await act(async () => renderer.unmount())

    globalThis.fetch = async () => jsonResponse({
      status: 'OK',
      profileUrl: 'https://steamcommunity.com/profiles/76561198000000001',
      fetchedAt: '2026-02-03T04:05:06.000Z',
      gameCount: 2,
      cs2: {
        appId: 730,
        name: 'Counter-Strike 2',
        playtimeForeverMinutes: 7260,
        playtimeForeverHours: 121,
        playtime2WeeksMinutes: 0,
        playtime2WeeksHours: 0,
        iconUrl: null,
      },
      dota2: null,
      topGames: [
        {
          appId: 730,
          name: 'Counter-Strike 2',
          playtimeForeverMinutes: 7260,
          playtimeForeverHours: 121,
          playtime2WeeksMinutes: 0,
          playtime2WeeksHours: 0,
          iconUrl: null,
        },
        {
          appId: 570,
          name: 'Dota 2',
          playtimeForeverMinutes: 120,
          playtimeForeverHours: 2,
          playtime2WeeksMinutes: 0,
          playtime2WeeksHours: 0,
          iconUrl: null,
        },
      ],
    })

    await act(async () => {
      renderer = TestRenderer.create(React.createElement(FriendSteamStats, {
        token: 'secret-token',
        userId: 'friend-id',
      }))
      await tick()
    })

    const html = JSON.stringify(renderer.toJSON())
    assert.match(html, /Steam/)
    assert.match(html, /Counter-Strike 2/)
    assert.match(html, /121 hrs/)
    assert.match(html, /Dota 2/)
    assert.match(html, /2 games/)
    assert.match(html, /View profile/)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    globalThis.fetch = originalFetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = originalAct
    await server.close()
  }
})
