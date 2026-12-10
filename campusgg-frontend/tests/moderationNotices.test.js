import test from 'node:test'
import assert from 'node:assert/strict'
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { createServer } from 'vite'

test('the notice inbox keeps selection, appeal drafts and read receipts separate for each message', async () => {
  const server = await createServer({ envDir: false, server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  const originals = Object.fromEntries(['window', 'document', 'fetch', 'matchMedia', 'IS_REACT_ACT_ENVIRONMENT'].map(key => [key, globalThis[key]]))
  let renderer
  try {
    const { default: Notices } = await server.ssrLoadModule('/src/components/ModerationNotices.jsx')
    const { useModerationNotices } = await server.ssrLoadModule('/src/hooks/useModerationNotices.js')
    globalThis.window = new EventTarget()
    globalThis.document = new EventTarget()
    globalThis.matchMedia = () => ({ matches: true })
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    const calls = []
    globalThis.fetch = (url, options) => new Promise(resolve => calls.push({ url, options, resolve }))
    function ProfileSections({ token, account }) {
      const notices = useModerationNotices(token)
      return React.createElement('main', { 'data-unread': notices.items.some(item => !item.read) },
        account && React.createElement(Notices, { notices }))
    }
    const nodeMock = () => ({
      open: false, isConnected: true, showModal() { this.open = true }, close() { this.open = false },
      focus() { document.activeElement = this },
    })
    const view = (token, account = false) => React.createElement(ProfileSections, { token, key: token, account })
    const respond = (index, items) => act(async () => calls[index].resolve(Response.json({ items })))
    const finish = (index, status) => act(async () => calls[index].resolve(new Response(null, { status })))
    const focus = () => act(async () => window.dispatchEvent(new Event('focus')))
    const unread = () => renderer.root.findByType('main').props['data-unread']
    const contents = () => JSON.stringify(renderer.toJSON())
    const click = async control => {
      const target = control.instance
      await act(async () => control.props.onClick({ currentTarget: target }))
      return target
    }
    const button = label => renderer.root.findAllByType('button').find(node =>
      node.children.some(child => typeof child === 'string' && child.trim() === label) || node.props['aria-label'] === label)
    const launcher = () => renderer.root.findByProps({ 'aria-haspopup': 'dialog' })
    const assertLauncherCount = count => {
      const badges = launcher().findAll(node => node.type === 'span' && node.props.className === 'notice-trigger-count')
      const visibleCount = count > 99 ? '99+' : String(count)
      assert.deepEqual(badges.map(badge => badge.children.join('')), count ? [visibleCount] : [])
      if (count) assert.equal(badges[0].props['aria-hidden'], 'true')
      const name = launcher().props['aria-label'] ?? launcher().children.filter(child => typeof child === 'string').join('').trim()
      assert.equal(name, count ? `Account notices, ${count} unread` : 'Account notices')
    }
    const reader = () => renderer.root.findByProps({ className: 'notice-reader' })
    const inbox = () => renderer.root.findByProps({ className: 'notice-inbox' })
    const rows = () => renderer.root.findAllByProps({ className: 'notice-row' })
    const row = index => click(rows()[index])
    const selectedRows = () => rows().filter(node => String(node.props['aria-current']) === 'true')
    const notice = {
      id: 'notice-1', type: 'post', action: 'remove', message: 'Keep the discussion respectful.',
      postTitle: 'Looking for teammates', createdAt: '2026-01-10T10:00:00Z', readAt: null, version: 1, appeal: null,
      reviewNote: 'Private review note', reporterUsername: 'Private reporter',
    }
    const other = { ...notice, id: 'notice-2', type: 'user', action: 'warn', postTitle: null, message: 'Please stop sending unsolicited invitations.' }
    const pending = { status: 'pending', reason: 'This post contains my own work.', submittedAt: notice.createdAt, response: null, reviewedAt: null }

    await act(async () => { renderer = TestRenderer.create(view('first-account'), { createNodeMock: nodeMock }) })
    assert.match(calls[0].url, /\/users\/me\/moderation-notices$/)
    assert.equal(calls[0].options.headers.Authorization, 'Bearer first-account')
    assert.equal(calls[0].options.cache, 'no-store')
    await respond(0, [notice, other])
    assert.ok(unread())
    assert.doesNotMatch(contents(), /Account notices/)
    await act(async () => renderer.update(view('first-account', true)))
    const openInbox = () => click(launcher())
    assertLauncherCount(2)
    await openInbox()
    assert.equal(inbox().findAllByProps({ className: 'notice-row' }).length, 2)
    assert.equal(reader().findAllByProps({ className: 'notice-row' }).length, 0)
    assert.ok(rows().every(node => node.props['aria-controls'] === reader().props.id))
    assert.equal(selectedRows().length, 0)
    assert.equal(calls.length, 1)
    assertLauncherCount(2)
    assert.doesNotMatch(contents(), /Keep the discussion respectful|unsolicited invitations/)
    await row(0)
    assert.deepEqual(selectedRows(), [rows()[0]])
    assert.deepEqual(reader().findByProps({ className: 'notice-message' }).children, [notice.message])
    assert.equal(inbox().findAllByProps({ className: 'notice-message' }).length, 0)
    assert.doesNotMatch(contents(), /Private review note|Private reporter|unsolicited invitations/)
    assert.match(calls[1].url, /\/moderation-notices\/read$/)
    assert.deepEqual(JSON.parse(calls[1].options.body), { notices: [{ id: notice.id, type: 'post', version: 1 }] })
    await finish(1, 503)
    assert.match(contents(), /Could not mark this notice as read/)
    assertLauncherCount(2)
    await click(button('Retry'))
    await finish(2, 204)
    assert.ok(unread(), 'The unopened second notice remains unread')
    assertLauncherCount(1)
    await row(0)
    assert.deepEqual(selectedRows(), [rows()[0]])
    assert.equal(calls.length, 3)

    await click(button('Appeal decision'))
    assert.match(contents(), /cannot be restored/)
    const draft = '  This post contains my own work.  '
    await act(async () => reader().findByType('textarea').props.onChange({ target: { value: draft } }))
    const secondRowButton = await row(1)
    assert.deepEqual(selectedRows(), [rows()[1]])
    assert.deepEqual(reader().findByProps({ className: 'notice-message' }).children, [other.message])
    assert.equal(inbox().findAllByType('textarea').length, 0)
    assert.equal(JSON.parse(calls[3].options.body).notices[0].id, other.id)
    await finish(3, 204)
    assert.equal(unread(), false)
    assertLauncherCount(0)
    await click(button('Appeal decision'))
    assert.equal(reader().findByType('textarea').props.value, '')
    await click(button('Back to inbox'))
    assert.equal(selectedRows().length, 0)
    assert.equal(document.activeElement, secondRowButton)
    assert.equal(renderer.root.findAllByType('dialog').length, 1)
    await row(0)
    assert.equal(reader().findByType('textarea').props.value, draft)
    assert.equal(calls.length, 4, 'Reopening a read notice does not write another receipt')
    await click(button('Back to inbox'))
    await row(0)
    assert.equal(reader().findByType('textarea').props.value, draft)
    await focus()
    let submit
    await act(async () => { submit = renderer.root.findByType('form').props.onSubmit({ preventDefault() {} }) })
    assert.match(calls[5].url, /\/moderation-notices\/post\/notice-1\/appeal$/)
    assert.equal(calls[5].options.method, 'POST')
    assert.deepEqual(JSON.parse(calls[5].options.body), { reason: pending.reason })
    await act(async () => { calls[5].resolve(Response.json(pending, { status: 201 })); await submit })
    await respond(4, [notice, other])
    assert.match(contents(), /Appeal pending/)
    assert.doesNotMatch(contents(), /Submit appeal/)
    await row(1)
    assert.equal(calls.length, 6)
    await focus()
    const decided = { ...notice, version: 2, appeal: { ...pending, status: 'overturned', response: 'The decision has been overturned.', reviewedAt: '2026-01-12T12:00:00Z' } }
    await respond(6, [decided, other])
    assert.ok(unread(), 'An appeal decision has its own receipt')
    assertLauncherCount(1)
    assert.equal(calls.length, 7)
    await row(0)
    assert.match(contents(), /Removal overturned/)
    assert.match(contents(), /The decision has been overturned/)
    assert.deepEqual(JSON.parse(calls[7].options.body).notices, [{ id: notice.id, type: notice.type, version: 2 }])
    await finish(7, 204)
    assert.equal(unread(), false)
    assertLauncherCount(0)
    await click(button('Close account notices'))
    assert.equal(renderer.root.findAllByType('dialog').length, 0)

    await focus()
    await act(async () => renderer.update(view('second-account', true)))
    assert.equal(calls[8].options.signal.aborted, true)
    assert.equal(calls[9].options.headers.Authorization, 'Bearer second-account')
    assertLauncherCount(0)
    await openInbox()
    assert.match(contents(), /Loading notices/)
    await respond(9, [])
    await respond(8, [notice])
    assert.match(contents(), /No account notices yet/)
    assertLauncherCount(0)
    assert.doesNotMatch(contents(), /Keep the discussion respectful/)
    await focus()
    await finish(10, 403)
    assert.match(contents(), /Account notices could not be loaded/)
    await click(button('Retry'))
    await respond(11, [])
    assert.match(contents(), /No account notices yet/)
    assert.equal(calls.length, 12)
    await click(button('Close account notices'))
    await focus()
    await respond(12, Array.from({ length: 101 }, (_, index) => ({ ...notice, id: String(index) })))
    assertLauncherCount(101)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    for (const [key, value] of Object.entries(originals)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
    await server.close()
  }
})
