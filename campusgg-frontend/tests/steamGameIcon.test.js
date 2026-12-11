import test from 'node:test'
import assert from 'node:assert/strict'
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { createServer } from 'vite'

test('Steam artwork preserves its frame and falls back when external game images fail', async () => {
  const previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const server = await createServer({ envDir: false, server: { middlewareMode: true, ws: false }, appType: 'custom' })
  let renderer
  try {
    const { default: Icon } = await server.ssrLoadModule('/src/components/SteamGameIcon.jsx')
    const render = game => React.createElement(Icon, { game, variant: 'cover', className: 'tile-art' })
    const game = { appId: 730, name: 'Counter-Strike 2', iconUrl: 'https://example.com/steam-icon.jpg' }
    await act(async () => { renderer = TestRenderer.create(render(game)) })
    const image = () => renderer.root.findByType('img')
    assert.ok(image().props.src.endsWith('/730/header.jpg'))
    await act(async () => image().props.onError())
    assert.equal(image().props.src, game.iconUrl)
    await act(async () => image().props.onError())
    assert.ok(image().props.src.includes('counter-strike-2.webp'))
    assert.ok(renderer.toJSON().props.className.includes('tile-art'))

    await act(async () => renderer.update(render({ appId: 620, name: 'Portal 2' })))
    assert.ok(image().props.src.endsWith('/620/header.jpg'))
    await act(async () => image().props.onError())
    assert.ok(JSON.stringify(renderer.toJSON()).includes('"P2"'))
    assert.equal(renderer.toJSON().props['aria-hidden'], 'true')
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct
    await server.close()
  }
})
