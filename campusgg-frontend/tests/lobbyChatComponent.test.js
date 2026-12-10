import test from 'node:test'
import { Buffer } from 'node:buffer'
import assert from 'node:assert/strict'
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { createServer } from 'vite'

async function loadComponent(server) {
  const imports = {
    '/node_modules/react/index.js': import.meta.resolve('react'),
    '/node_modules/react/jsx-dev-runtime.js': import.meta.resolve('react/jsx-dev-runtime'),
    '/node_modules/lucide-react/dist/esm/lucide-react.mjs': import.meta.resolve('lucide-react'),
    '/src/components/chat/ChatAvatar.jsx': `data:text/javascript,${encodeURIComponent('export default function ChatAvatar() { return null }')}`,
    '/src/components/chat/TypingIndicator.jsx': `data:text/javascript,${encodeURIComponent('export default function TypingIndicator() { return null }')}`,
    '/src/hooks/useLobbyTyping.js': `data:text/javascript,${encodeURIComponent('export function useLobbyTyping() { return { names: [], publish: { current: null } } }')}`,
  }
  async function moduleUrl(path) {
    const { code } = await server.transformRequest(path)
    const source = code.replace(/"([^"]+)"/g, (match, specifier) => {
      if (imports[specifier]) return JSON.stringify(imports[specifier])
      if (specifier.startsWith('/src/') || specifier.startsWith('/node_modules/')) {
        return JSON.stringify(new URL(`..${specifier}`, import.meta.url).href)
      }
      return match
    })
    return `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
  }
  const messageText = '/src/components/chat/MessageText.jsx'
  imports[messageText] = await moduleUrl(messageText)
  return (await import(await moduleUrl('/src/components/LobbyChat.jsx'))).default
}

test('history and newly sent chat messages link web addresses and preserve the surrounding text', async () => {
  const original = { window: globalThis.window, fetch: globalThis.fetch, act: globalThis.IS_REACT_ACT_ENVIRONMENT }
  const history = {
    id: 'history', sender: { id: 'other', username: 'Other' }, createdAt: '2026-01-01T00:00:00Z',
    content: 'Guide (https://example.org/wiki/Game_(mode)).\nAlso http://example.net/faq?tab=1&lang=en!',
  }
  const draft = 'Lobby: https://example.org/join#squad, www.example.org/teams or discord.gg/squad\u3002\nftp://example.org/archive, steam://example.org/play and javascript:void(0) are text.'
  const sentLabels = ['https://example.org/join#squad', 'www.example.org/teams', 'discord.gg/squad']
  const sentUrls = ['https://example.org/join#squad', 'https://www.example.org/teams', 'https://discord.gg/squad']
  let sent
  let finishRefresh
  const refresh = new Promise(resolve => { finishRefresh = resolve })
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  globalThis.window = globalThis
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('/read-state')) return Response.json({ unreadMessageIds: [] })
    if (options.method === 'POST') {
      sent = { id: 'sent', sender: { id: 'self', username: 'Self' }, createdAt: '2026-01-01T00:01:00Z', content: JSON.parse(options.body).content }
      return Response.json(sent)
    }
    if (sent) await refresh
    return Response.json(sent ? [history, sent] : [history])
  }
  const server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  let renderer
  const textOf = node => typeof node === 'string' ? node : node.children.map(textOf).join('')
  function checkBubble(message, urls, labels = urls) {
    const bubble = renderer.root.findByProps({ 'data-message-id': message.id }).findByProps({ className: 'chat-message-bubble' })
    assert.equal(textOf(bubble), message.content)
    const links = bubble.findAllByType('a')
    assert.deepEqual(links.map(link => link.props.href), urls)
    assert.deepEqual(links.map(textOf), labels)
    for (const link of links) {
      assert.equal(link.props.target, '_blank')
      assert.ok(link.props.rel.split(/\s+/).includes('noopener'))
    }
  }
  try {
    const LobbyChat = await loadComponent(server)
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(LobbyChat, { lobbyId: 'lobby', token: 'token', isMember: true, userId: 'self' }))
    })
    checkBubble(history, ['https://example.org/wiki/Game_(mode)', 'http://example.net/faq?tab=1&lang=en'])
    act(() => renderer.root.findByType('textarea').props.onChange({ target: { value: draft } }))
    await act(async () => renderer.root.findByType('form').props.onSubmit({ preventDefault() {} }))
    assert.equal(sent.content, draft)
    checkBubble(sent, sentUrls, sentLabels)
    await act(async () => { finishRefresh() })
    checkBubble(sent, sentUrls, sentLabels)
  } finally {
    finishRefresh()
    if (renderer) await act(async () => renderer.unmount())
    await server.close()
    globalThis.window = original.window
    globalThis.fetch = original.fetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = original.act
  }
})

test('manual scrolling marks viewed unread messages without marking the initial view', async () => {
  const original = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch, IntersectionObserver: globalThis.IntersectionObserver, act: globalThis.IS_REACT_ACT_ENVIRONMENT }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const requests = []
  const messages = ['first', 'second'].map((id) => ({
    id, content: id, createdAt: '2026-01-01T00:00:00Z', sender: { id: 'other', username: 'Other', displayName: '  Campus Player  ', profilePictureVersion: 'avatar-version' },
  }))
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url, method: options.method || 'GET' })
    return { ok: true, json: async () => url.endsWith('/read-state') ? { unreadMessageIds: ['first', 'second'] } : url.endsWith('/read') ? { success: true } : messages }
  }
  const observers = []
  globalThis.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; observers.push(this) }
    observe() {}
    disconnect() {}
  }
  const targets = messages.map(({ id }) => ({ dataset: { messageId: id } }))
  const history = {
    getBoundingClientRect: () => ({ top: 0 }), scrollHeight: 1000, scrollTop: 300, clientHeight: 200, offsetTop: 0,
    querySelectorAll: () => targets, querySelector: () => null, scrollTo() {},
  }
  const server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  let renderer
  try {
    const LobbyChat = await loadComponent(server)
    globalThis.window = globalThis
    globalThis.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} }
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(LobbyChat, { lobbyId: 'lobby', token: 'token', isMember: true, userId: 'self' }), {
        createNodeMock: (element) => element.props.role === 'log' ? history : element.type === 'textarea' ? { style: {}, scrollHeight: 20 } : { getBoundingClientRect: () => ({ top: 20 }) },
      })
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    assert.equal(requests.filter(request => request.method === 'POST').length, 0)
    assert.equal(observers.length, 1) // The divider observes visibility independently of read receipts.
    const log = renderer.root.findByProps({ role: 'log' })
    assert.equal(log.findAllByProps({ className: 'lobby-chat-message-heading' }).length, 1)
    assert.equal(log.findAllByProps({ className: 'lobby-chat-message-avatar' }).length, 1)
    assert.equal(log.findAllByType('time').length, 1)
    assert.ok(log.findAllByType('article').every(message => message.props['data-new'] === false))
    const avatar = log.findByProps({ userId: 'other' })
    assert.equal(avatar.props.name, 'Campus Player')
    assert.equal(avatar.props.profilePictureVersion, 'avatar-version')
    await act(async () => {
      log.props.onWheel()
      history.scrollTop = 250
      log.props.onScroll()
    })
    assert.ok(observers.length > 0)
    await act(async () => {
      observers.at(-1).callback([{ isIntersecting: true, target: targets[0] }])
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    assert.deepEqual(requests.filter(request => request.method === 'POST').map(request => request.url), ['http://localhost:3000/lobbies/lobby/messages/first/read'])
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    await server.close()
    globalThis.window = original.window
    globalThis.document = original.document
    globalThis.fetch = original.fetch
    globalThis.IntersectionObserver = original.IntersectionObserver
    globalThis.IS_REACT_ACT_ENVIRONMENT = original.act
  }
})

test('consecutive submissions keep the next draft and allow retry of just the failed message', async () => {
  const original = { window: globalThis.window, fetch: globalThis.fetch, act: globalThis.IS_REACT_ACT_ENVIRONMENT }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  globalThis.window = globalThis
  const requests = []
  globalThis.fetch = async (url, options) => {
    if (options.method === 'POST') {
      return new Promise(resolve => requests.push({ content: JSON.parse(options.body).content, resolve }))
    }
    return { ok: true, json: async () => url.endsWith('/read-state') ? { unreadMessageIds: [] } : [] }
  }
  const server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  let renderer
  try {
    const LobbyChat = await loadComponent(server)
    const inputNode = { style: {}, focus() { this.focused = true } }
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(LobbyChat, { lobbyId: 'lobby', token: 'token', isMember: true, userId: 'self' }), {
        createNodeMock: element => element.type === 'textarea' ? inputNode : null,
      })
    })
    const input = renderer.root.findByType('textarea')
    const edit = text => act(() => input.props.onChange({ target: { value: text } }))
    const submit = () => renderer.root.findByType('form').props.onSubmit({ preventDefault() {} })
    edit('First')
    act(() => { submit(); submit() })
    assert.equal(input.props.value, '')
    assert.ok(inputNode.focused && !input.props.disabled)
    edit('Second')
    act(submit)
    edit('Third draft')
    assert.deepEqual(requests.map(r => r.content), ['First'])
    await act(async () => requests[0].resolve({ ok: false, json: async () => ({ message: 'Offline' }) }))
    assert.deepEqual(requests.map(r => r.content), ['First', 'Second'])
    const succeed = index => act(async () => requests[index].resolve({ ok: true, json: async () => ({
      id: String(index), content: requests[index].content, createdAt: new Date().toISOString(), sender: { id: 'self', username: 'Self' },
    }) }))
    await succeed(1)
    assert.equal(input.props.value, 'Third draft')
    act(() => renderer.root.findByProps({ role: 'alert' }).findByType('button').props.onClick())
    assert.deepEqual(requests.map(r => r.content), ['First', 'Second', 'First'])
    await succeed(2)
    assert.equal(input.props.value, 'Third draft')
    assert.equal(renderer.root.findByType('textarea'), input)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    await server.close()
    globalThis.window = original.window
    globalThis.fetch = original.fetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = original.act
  }
})
