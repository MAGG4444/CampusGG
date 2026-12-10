import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('lobby cards use membership styling and keep the game beside the title', async () => {
  const server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  try {
    const { default: LobbyCard } = await server.ssrLoadModule('/src/components/LobbyCard.jsx')
    const render = (role) => renderToStaticMarkup(React.createElement(LobbyCard, { lobbyName: 'Lobby', userName: 'Host', details: '', isJoined: Boolean(role) }))
    assert.doesNotMatch(render('host'), /joined-indicator/)
    assert.doesNotMatch(render('member'), /joined-indicator/)
    assert.match(render('host'), /lobby-card-title[^>]*>Lobby<\/h2><span class="lobby-game-badge"[^>]*>Unspecified<\/span>/)
    const known = renderToStaticMarkup(React.createElement(LobbyCard, { lobbyName: 'Lobby', game: 'Dota' }))
    assert.match(known, /<img src="[^"]*dota2-dark\.png" alt="Dota"/)
    const unknown = renderToStaticMarkup(React.createElement(LobbyCard, { lobbyName: 'Lobby', game: 'Other game' }))
    assert.match(unknown, /class="lobby-game-badge" title="Other game">Other game<\/span>/)
    assert.match(render('host'), /class="lobby-card lobby-card-joined"/)
    assert.match(render('host'), /Host · Any skill/)
    assert.doesNotMatch(render('host'), /Hosted by/)
    assert.match(render('member'), /class="lobby-card lobby-card-joined"/)
    assert.match(render(null), /class="lobby-card"/)
    assert.doesNotMatch(render(null), /lobby-card-joined/)
    assert.match(render('member'), /Open Lobby/)
    assert.doesNotMatch(render(null), /joined-indicator/)
    const full = renderToStaticMarkup(React.createElement(LobbyCard, { lobbyName: 'Full', userName: 'Host', visibility: 'public', memberCount: 5, participantLimit: 5 }))
    assert.match(full, /5 \/ 5 players/)
    assert.match(full, />Full<\/button>/)
    assert.match(full, /disabled/)
    const friends = renderToStaticMarkup(React.createElement(LobbyCard, { lobbyName: 'Friends night', visibility: 'friends', memberCount: 5, participantLimit: 5, onOpen: () => {} }))
    assert.match(friends, />View Lobby<\/button>/)
    assert.doesNotMatch(friends, /disabled/)
    const unlimited = renderToStaticMarkup(React.createElement(LobbyCard, { lobbyName: 'Open', userName: 'Host', visibility: 'public', memberCount: 12, participantLimit: null }))
    assert.match(unlimited, /12 \/ ∞ players/)
    assert.match(unlimited, /Join Lobby/)
    const joining = renderToStaticMarkup(React.createElement(LobbyCard, { lobbyName: 'Joining', userName: 'Host', visibility: 'public', isJoining: true }))
    assert.match(joining, /Joining\.\.\./)
    assert.match(joining, /disabled/)
    const joinedFull = renderToStaticMarkup(React.createElement(LobbyCard, { lobbyName: 'Joined', userName: 'Host', visibility: 'public', isJoined: true, isJoining: true, memberCount: 5, participantLimit: 5 }))
    assert.match(joinedFull, /Open Lobby/)
    assert.doesNotMatch(joinedFull, /disabled/)
    assert.match(render(null), /\? \/ \? players/)
    const zero = renderToStaticMarkup(React.createElement(LobbyCard, { lobbyName: 'Empty', userName: 'Host', memberCount: 0, participantLimit: 5 }))
    assert.match(zero, /0 \/ 5 players/)
  } finally {
    await server.close()
  }
})
