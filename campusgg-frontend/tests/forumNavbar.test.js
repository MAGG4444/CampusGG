import test from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { createServer } from 'vite'
import { readFile } from 'node:fs/promises'

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
const react = JSON.stringify(import.meta.resolve('react'))

async function loadComponent(server, name, imports) {
  let source = (await server.transformRequest(`/src/components/${name}.jsx`)).code
  const replacements = {
    '/node_modules/react/index.js': import.meta.resolve('react'),
    '/node_modules/react/jsx-dev-runtime.js': import.meta.resolve('react/jsx-dev-runtime'),
    '/node_modules/lucide-react/dist/esm/lucide-react.mjs': import.meta.resolve('lucide-react'),
    ...imports,
  }
  for (const [from, to] of Object.entries(replacements)) {
    source = source.replace(JSON.stringify(from), JSON.stringify(to))
  }
  return moduleUrl(source.replace(/^import .*\.css.*$/gm, ''))
}

test('notifications and forum channels switch exclusively by click, hover and keyboard', async () => {
  const oldStorage = globalThis.sessionStorage
  const oldPath = globalThis.__navbarTestPath
  const oldWindow = globalThis.window
  const oldDocument = globalThis.document
  globalThis.sessionStorage = { getItem: () => null }
  globalThis.__navbarTestPath = '/lobby'
  globalThis.window = { addEventListener() {}, removeEventListener() {}, setInterval: () => 1, clearInterval() {} }
  globalThis.document = new EventTarget()
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  let renderer
  try {
    const router = moduleUrl(`import React from ${react}; export const useLocation=()=>({pathname:globalThis.__navbarTestPath,key:globalThis.__navbarTestPath}); export const Link=p=>React.createElement('a',{href:p.to,onClick:p.onClick},p.children); export const NavLink=p=>React.createElement('a',{...p,href:p.to},p.children)`)
    const inbox = await loadComponent(server, 'ForumNotificationInbox', {
      '/node_modules/react-router-dom/dist/index.mjs': router,
      '/src/hooks/useForumInbox.js': moduleUrl('export const useForumInbox=()=>({pages:{likes:{items:[]}},unreadCount:0,unreadByCategory:{},refresh(){},refreshWhenIdle(){}})'),
      '/src/utils/forumNotificationPresentation.js': new URL('../src/utils/forumNotificationPresentation.js', import.meta.url).href,
      '/src/components/CountBadge.jsx': moduleUrl('export default function Badge(){return null}'),
    })
    const { default: Navbar } = await import(await loadComponent(server, 'Navbar', {
      '/src/assets/campusgg_logo.svg?import': moduleUrl('export default "/src/assets/campusgg_logo.svg"'),
      '/node_modules/react-router-dom/dist/index.mjs': router,
      '/src/context/useAuth.js': moduleUrl('export const useAuth=()=>({isAuthenticated:true,token:"token"})'),
      '/src/context/chatContext.js': moduleUrl('export const useChat=()=>({connections:{incoming:[{id:"requester"}]}})'),
      '/src/context/forumChannelsContext.js': moduleUrl('export const useForumChannels=()=>({channels:[{id:"1",slug:"game",name:"Game"}]})'),
      '/src/components/ChannelLogo.jsx': moduleUrl('export default function Logo(){return null}'),
      '/src/components/ForumNotificationInbox.jsx': inbox,
      '/src/components/FriendRequestBadge.jsx': moduleUrl(`import React from ${react}; export default function Badge({count}){return count ? React.createElement('span',{className:'request-count'},count) : null}`),
    }))
    let nativeOpen = false
    const panelNode = {
      matches: selector => selector === ':popover-open' && nativeOpen,
      hidePopover: () => toggleNative(false),
    }
    function toggleNative(open) {
      if (open === nativeOpen) return
      const section = renderer.root.findByType('section')
      section.props.onBeforeToggle({ newState: open ? 'open' : 'closed' })
      nativeOpen = open
    }
    let focused
    const channelNode = {}
    const forumNode = {
      contains: node => node === channelNode,
      querySelector: selector => ({ focus: () => { focused = selector === 'a' ? 'forum' : 'channel' } }),
    }
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(Navbar), { createNodeMock: element => {
        if (element.props.className === 'notification-inbox') return panelNode
        if (element.type === 'div' && element.props.className?.startsWith('nav-forum ')) return forumNode
        return null
      } })
    })
    const navigation = renderer.root.findByType('nav')
    const notifications = navigation.findByProps({ 'aria-label': 'Notifications' })
    assert.equal(notifications.props.popoverTarget, renderer.root.findByType('section').props.id)
    const clickNotifications = () => act(async () => toggleNative(!nativeOpen))
    const controls = navigation.findAll(node => node.type === 'a' || node === notifications)
    assert.equal(controls[0].props.href, '/lobby')
    assert.equal(controls.at(-3).props.href, '/chat')
    assert.equal(controls.at(-2), notifications)
    assert.equal(controls.at(-1).props.href, '/profile')
    const friends = renderer.root.findByProps({ href: '/chat' })
    assert.equal(friends.props['aria-label'], 'Friends, 1 pending friend request')
    assert.equal(friends.findByProps({ className: 'request-count' }).children[0], '1')
    const forum = renderer.root.findByProps({ href: '/forum' })
    function expectPanel(panel) {
      assert.equal(forum.props['aria-expanded'], panel === 'forum')
      assert.equal(notifications.props['aria-expanded'], panel === 'notifications')
      assert.equal(nativeOpen, panel === 'notifications')
      assert.equal(renderer.root.findByProps({ id: 'nav-forum-channels' }).props.inert, panel !== 'forum')
    }
    expectPanel(null)
    assert.equal(renderer.root.findAllByProps({ className: 'nav-forum-toggle' }).length, 0)
    const region = () => renderer.root.findAllByType('div').find(node => node.props.className?.startsWith('nav-forum '))
    const enter = (pointerType = 'mouse') => act(async () => region().props.onPointerEnter({ pointerType }))
    await clickNotifications()
    expectPanel('notifications')
    await enter('touch')
    expectPanel('notifications')
    await enter()
    expectPanel('forum')
    await clickNotifications()
    expectPanel('notifications')
    await act(async () => region().props.onPointerLeave({ pointerType: 'mouse' }))
    expectPanel('notifications')
    await clickNotifications()
    expectPanel(null)
    await enter()
    await act(async () => document.dispatchEvent(new Event('pointerdown')))
    expectPanel(null)
    await enter()
    assert.match(region().props.className, /is-open/)
    assert.equal(renderer.root.findByProps({ href: '/forum/channel/game' }).children.at(-1), 'Game')
    const escape = new Event('keydown', { cancelable: true })
    Object.defineProperty(escape, 'key', { value: 'Escape' })
    document.activeElement = channelNode
    await act(async () => document.dispatchEvent(escape))
    expectPanel(null)
    assert.equal(focused, 'forum')
    const oldFrame = globalThis.requestAnimationFrame
    globalThis.requestAnimationFrame = (callback) => callback()
    let prevented = false
    focused = null
    try {
      await clickNotifications()
      await act(async () => forum.props.onKeyDown({ key: 'ArrowDown', preventDefault: () => { prevented = true }, currentTarget: { parentElement: forumNode } }))
      assert.equal(prevented, true)
      expectPanel('forum')
      assert.equal(focused, 'channel')
      assert.equal(forum.props.href, '/forum')
    } finally { globalThis.requestAnimationFrame = oldFrame }
    globalThis.__navbarTestPath = '/chat'
    await act(async () => renderer.update(React.createElement(Navbar)))
    expectPanel(null)
    assert.equal(friends.props['aria-label'], undefined)
    assert.equal(friends.findAllByProps({ className: 'request-count' }).length, 0)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    globalThis.sessionStorage = oldStorage
    globalThis.__navbarTestPath = oldPath
    globalThis.window = oldWindow
    globalThis.document = oldDocument
    delete globalThis.IS_REACT_ACT_ENVIRONMENT
    await server.close()
  }
})

test('dropdown surface is anchored to Forum and joins its trigger', async () => {
  const css = await readFile(new URL('../src/components/Navbar.css', import.meta.url), 'utf8')
  assert.match(css, /\.nav-forum-menu\s*\{[^}]*left:\s*0;/)
  assert.match(css, /\.nav-forum\.is-open\s*>\s*\.nav-link\s*\{[^}]*border-bottom-color:\s*transparent/)
  assert.match(css, /\.nav-forum\.is-open::after\s*\{/)
  assert.match(css, /\.nav-forum-menu\s*\{[^}]*top:\s*calc\(100% - 1px\)/)
})

test('notification categories keep their content during slow requests and background refreshes', async () => {
  const oldWindow = globalThis.window
  const oldFetch = globalThis.fetch
  const oldAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  let scheduled
  const reads = []
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  globalThis.window = Object.assign(new EventTarget(), {
    setTimeout(fn) { scheduled = fn; return 1 },
    clearTimeout() { scheduled = null },
    setInterval() { return 2 },
    clearInterval() {},
  })
  globalThis.fetch = (url, options) => {
    if (options.method === 'PATCH') return Promise.resolve(new Response(null, { status: 204 }))
    return new Promise(resolve => reads.push({
      query: new URL(url).searchParams, signal: options.signal,
      finish: data => resolve(Response.json(data)),
    }))
  }
  const server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  let renderer
  try {
    const { default: Inbox } = await import(await loadComponent(server, 'ForumNotificationInbox', {
      '/node_modules/react-router-dom/dist/index.mjs': moduleUrl(`import React from ${react}; export const Link=p=>React.createElement('a',{...p,href:p.to},p.children)`),
      '/src/hooks/useForumInbox.js': new URL('../src/hooks/useForumInbox.js', import.meta.url).href,
      '/src/utils/forumNotificationPresentation.js': new URL('../src/utils/forumNotificationPresentation.js', import.meta.url).href,
      '/src/components/CountBadge.jsx': moduleUrl('export default function Badge(){return null}'),
    }))
    const viewport = { scrollTop: 0 }
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(Inbox, { open: true, token: 'test-session', onOpenChange() {} }), {
        createNodeMock: element => element.props.className === 'notification-inbox-scroll' ? viewport : null,
      })
    })
    const start = async category => {
      assert.equal(typeof scheduled, 'function')
      await act(async () => { scheduled() })
      assert.equal(reads.at(-1).query.get('category'), category)
      return reads.at(-1)
    }
    const result = (items, nextCursor = null) => ({ items, nextCursor, unreadCount: 2, unreadByCategory: { likes: 2 } })
    const like = id => ({ id, kind: 'post_like', actorName: id, postId: 'post', postTitle: 'Test post', createdAt: '2026-01-01T00:00:00Z' })
    const finish = (read, data) => act(async () => read.finish(data))
    const click = button => act(async () => { button.props.onClick() })
    const tab = label => renderer.root.findByProps({ 'aria-label': 'Notification categories' }).findAllByType('button').find(button => button.children.includes(label))
    const region = () => renderer.root.findByProps({ role: 'region' })
    const more = () => renderer.root.findByProps({ className: 'notification-inbox-action notification-inbox-more' })
    await finish(await start('likes'), result([like('first')], 'first'))
    await click(more())
    assert.equal(reads.at(-1).query.get('before'), 'first')
    await finish(reads.at(-1), result([like('second')]))
    const originalRegion = region()
    viewport.scrollTop = 105
    await act(async () => region().props.onScroll({ currentTarget: viewport }))
    await click(tab('Replies'))
    const stale = await start('replies')
    assert.equal(region().props['aria-label'], 'Likes')
    assert.equal(region().findAllByType('a').length, 2)
    assert.equal(tab('Replies').props['aria-busy'], true)
    assert.equal(tab('Replies').props['aria-pressed'], true)
    assert.equal(viewport.scrollTop, 105)
    await click(tab('Follows'))
    const follows = await start('follows')
    assert.equal(stale.signal.aborted, true)
    await finish(follows, result([]))
    await finish(stale, result([like('obsolete')]))
    const empty = () => renderer.root.findByProps({ className: 'notification-inbox-empty' }).children.at(-1)
    assert.equal(empty(), 'No post follows yet.')
    assert.equal(viewport.scrollTop, 0)
    assert.equal(region(), originalRegion)
    await click(tab('Likes'))
    assert.equal(region().findAllByType('a').length, 2)
    assert.equal(viewport.scrollTop, 105)
    await finish(await start('likes'), result([like('first')], 'first'))
    assert.equal(region().findAllByType('a').length, 2)
    await click(tab('Follows'))
    await start('follows')
    assert.equal(empty(), 'No post follows yet.')
    const markAll = renderer.root.findAllByType('button').find(button => button.children.includes('Mark all as read'))
    await click(markAll)
    await finish(reads.at(-1), { ...result([]), unreadCount: 0, unreadByCategory: {} })
    await click(tab('Likes'))
    assert.deepEqual(region().findAllByType('a').map(link => link.props['data-unread']), [false, false])
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    globalThis.window = oldWindow
    globalThis.fetch = oldFetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = oldAct
    await server.close()
  }
})
