import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('channel logos use the selected local artwork for each game', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  try {
    const { default: Logo } = await server.ssrLoadModule('/src/components/ChannelLogo.jsx')
    const icons = {
      'counter-strike-2': 'counter-strike-2.webp',
      dota: 'dota2-dark.png',
      'league-of-legends': 'league-of-legends-icon.webp',
      minecraft: 'minecraft.webp',
      'overwatch-2': 'overwatch-2-icon-light.webp',
      'rocket-league': 'rocket-league.webp',
      'stardew-valley': 'stardew-valley-icon-transparent.webp',
      valorant: 'valorant-icon.png',
    }
    for (const [slug, file] of Object.entries(icons)) {
      const markup = renderToStaticMarkup(React.createElement(Logo, { channel: { slug }, small: true }))
      assert.ok(markup.includes(`<img src="/src/assets/game-icons/${file}" alt=""/>`))
    }
    const fallback = renderToStaticMarkup(React.createElement(Logo, { channel: { slug: 'unknown' } }))
    assert.match(fallback, /<svg/)
  } finally {
    await server.close()
  }
})
