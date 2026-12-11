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

test('friend Steam stats show linked library metadata and hide when unavailable', async () => {
  const originalFetch = globalThis.fetch
  const originalAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const server = await createServer({
    envDir: false,
    server: { middlewareMode: true, ws: false },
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

    const stats = {
      status: 'OK',
      profileUrl: 'https://steamcommunity.com/profiles/76561198000000001',
      fetchedAt: '2026-02-03T04:05:06.000Z',
      gameCount: 2,
      topGames: [
        { appId: 730, name: 'Counter-Strike 2', playtimeForeverMinutes: 7260 },
      ],
    }
    globalThis.fetch = async url => {
      if (url.endsWith('/stats?top=5')) return jsonResponse(stats)
      return jsonResponse({ presenceStatus: 'VISIBLE', currentGame: null, recentGames: [] })
    }

    await act(async () => {
      renderer = TestRenderer.create(React.createElement(FriendSteamStats, {
        token: 'secret-token',
        userId: 'friend-id',
      }))
      await tick()
    })

    const footer = renderer.root.findByProps({ className: 'friend-steam-footer' })
    const count = footer.findByProps({ className: 'steam-library-count' })
    assert.equal(count.children.join(''), '2 games')
    assert.match(count.props.title, /^Last synced /)
    assert.equal(footer.findByProps({ 'aria-label': 'Open Steam profile' }).props.href, stats.profileUrl)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    globalThis.fetch = originalFetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = originalAct
    await server.close()
  }
})
