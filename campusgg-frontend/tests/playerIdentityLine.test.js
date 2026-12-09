import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('list identities retain saved game order and omit duplicates, blank games and lobby metadata', async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  try {
    const { default: PlayerIdentityLine } = await server.ssrLoadModule('/src/components/PlayerIdentityLine.jsx')
    const label = (profileGames, viewerGames = ['Chess', 'csgo', 'CS2', 'Valorant', 'LoL']) => renderToStaticMarkup(createElement(PlayerIdentityLine, {
      viewerGames,
      person: { username: 'Test1', profileGames, sharedGame: 'Chess' },
    }))
    assert.match(label(['CS2', ' Valorant ', 'cs2', '']), />@Test1 · CS2 · Valorant</)
    assert.match(label(['LoL', 'Valorant', 'Counter-Strike 2']), />@Test1 · CS2 · Valorant</)
    assert.match(label([' league ']), />@Test1 · League of Legends</)
    assert.match(label(['Rocket League']), />@Test1</)
    assert.match(label(['Chess'], []), />@Test1</)
    assert.match(label([]), />@Test1</)
    assert.match(label(undefined), />@Test1</)
  } finally {
    await server.close()
  }
})
