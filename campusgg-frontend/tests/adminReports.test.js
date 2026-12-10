import test from 'node:test'
import assert from 'node:assert/strict'
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'

test('the admin queue guards account changes and clears private content after a denied review', async () => {
  const originalFetch = globalThis.fetch
  const originalAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const server = await createServer({ envDir: false, server: { middlewareMode: true }, appType: 'custom' })
  const { default: AdminReports } = await server.ssrLoadModule('/src/pages/AdminReports.jsx')
  const { AuthContext } = await server.ssrLoadModule('/src/context/authContext.js')
  const row = { id: 'report-one', type: 'reply', postId: 'post-one', targetId: 'reply-one', reason: 'harassment',
    status: 'pending', createdAt: '2026-01-01T00:00:00Z', content: 'Private report context', parentContent: 'Parent text',
    postTitle: 'Original post', reporterUsername: 'reporter', targetName: 'author' }
  const page = items => new Response(JSON.stringify({ page: 1, pageSize: 20, total: items.length, items }))
  let completePrevious
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    if (options.headers.Authorization === 'Bearer previous') return new Promise(resolve => { completePrevious = resolve })
    if (options.method === 'PATCH') return new Response('{"message":"Forbidden"}', { status: 403 })
    return page([row])
  }
  let renderer
  function Session({ id, admin }) {
    const [denied, setDenied] = React.useState(false)
    return React.createElement(AuthContext.Provider, { value: { user: { id, isAdmin: admin && !denied }, token: id,
      isAuthenticated: true, clearAdminAccess: () => setDenied(true) } }, React.createElement(AdminReports))
  }
  const view = (id, admin) => React.createElement(MemoryRouter, { initialEntries: ['/admin/reports'] },
    React.createElement(Session, { id, admin }))
  try {
    await act(async () => { renderer = TestRenderer.create(view('member', false)) })
    assert.equal(calls.length, 0)
    assert.match(JSON.stringify(renderer.toJSON()), /Access denied/)
    await act(async () => renderer.update(view('previous', true)))
    await act(async () => renderer.update(view('current', true)))
    await act(async () => completePrevious(page([{ ...row, postTitle: 'Previous account data' }])))
    assert.doesNotMatch(JSON.stringify(renderer.toJSON()), /Previous account data/)
    assert.match(calls.at(-1).url, /\/admin\/reports\?status=pending&page=1$/)
    const queueButton = renderer.root.findByProps({ className: 'moderation-row' })
    await act(async () => queueButton.props.onClick({ currentTarget: null }))
    assert.match(JSON.stringify(renderer.toJSON()), /Parent text/)
    assert.equal(renderer.root.findByProps({ className: 'moderation-text-link', to: '/forum/post-one#reply-reply-one' }).props.to, '/forum/post-one#reply-reply-one')
    await act(async () => renderer.root.findByProps({ type: 'radio', value: 'dismiss' }).props.onChange())
    await act(async () => renderer.root.findByType('textarea').props.onChange({ target: { value: '  Reviewed in context.  ' } }))
    await act(async () => renderer.root.findByType('form').props.onSubmit({ preventDefault() {} }))
    assert.deepEqual(JSON.parse(calls.at(-1).options.body), { action: 'dismiss', note: 'Reviewed in context.' })
    assert.match(JSON.stringify(renderer.toJSON()), /Access denied/)
    assert.doesNotMatch(JSON.stringify(renderer.toJSON()), /Private report context|Original post/)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    await server.close()
    globalThis.fetch = originalFetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = originalAct
  }
})

test('reviewers choose an explicit outcome, confirm removals and see recorded decisions', async () => {
  const originalFetch = globalThis.fetch
  const originalAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const server = await createServer({ envDir: false, server: { middlewareMode: true }, appType: 'custom' })
  const { default: AdminReports } = await server.ssrLoadModule('/src/pages/AdminReports.jsx')
  const { AuthContext } = await server.ssrLoadModule('/src/context/authContext.js')
  const base = { reason: 'spam', status: 'pending', createdAt: '2026-01-01T00:00:00Z', canWarn: true, targetName: 'player' }
  const items = [{ ...base, type: 'user', id: 'one' }, { ...base, type: 'post', id: 'two', canRemove: true },
    { ...base, type: 'reply', id: 'legacy', status: 'resolved', reviewNote: 'Historical decision' }]
  const patches = []
  globalThis.fetch = async (url, options) => {
    if (options.method === 'PATCH') {
      const body = JSON.parse(options.body)
      patches.push(body)
      Object.assign(items.find(item => url.endsWith('/' + item.id)), body, { status: 'resolved', reviewNote: body.note })
      return Response.json({})
    }
    const filtered = items.filter(item => item.status === new URL(url).searchParams.get('status'))
    return Response.json({ page: 1, total: filtered.length, pageSize: 20, items: filtered })
  }
  let renderer
  try {
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(MemoryRouter, null,
        React.createElement(AuthContext.Provider, { value: { isAuthenticated: true, token: 'local', user: { id: 'moderator', isAdmin: true } } },
          React.createElement(AdminReports))))
    })
    const row = index => renderer.root.findAllByProps({ className: 'moderation-row' })[index]
    const choose = async value => act(async () => renderer.root.findByProps({ type: 'radio', value }).props.onChange())
    const fill = async (id, value) => act(async () => renderer.root.findByProps({ id }).props.onChange({ target: { value } }))
    const submit = async () => act(async () => renderer.root.findByType('form').props.onSubmit({ preventDefault() {} }))
    const screen = () => JSON.stringify(renderer.toJSON())

    await act(async () => row(0).props.onClick())
    assert.doesNotMatch(screen(), /Back to reports|Resolve report|Remove user/)
    assert.equal(renderer.root.findAllByProps({ type: 'submit' }).length, 0)
    await choose('warn')
    await fill('moderation-note', ' private evidence ')
    await submit()
    assert.equal(patches.length, 0)
    await fill('moderation-message', ' please respect other players ')
    await submit()
    assert.deepEqual(patches[0], { action: 'warn', note: 'private evidence', message: 'please respect other players' })
    assert.match(screen(), /Warning sent/)

    await act(async () => row(0).props.onClick())
    await choose('remove')
    await fill('moderation-note', 'confirmed spam')
    await fill('moderation-message', 'Your post was removed for spam.')
    assert.equal(renderer.root.findByProps({ type: 'submit' }).props.disabled, true)
    await submit()
    assert.equal(patches.length, 1)
    await act(async () => renderer.root.findByProps({ type: 'checkbox' }).props.onChange({ target: { checked: true } }))
    await submit()
    assert.deepEqual(patches[1], { action: 'remove', note: 'confirmed spam', message: 'Your post was removed for spam.' })
    assert.match(screen(), /Post removed/)

    await act(async () => renderer.root.findAllByType('button').find(button => button.children[0] === 'Resolved').props.onClick())
    await act(async () => row(0).props.onClick())
    assert.match(screen(), /Warning sent/)
    assert.match(screen(), /please respect other players/)
    await act(async () => row(2).props.onClick())
    assert.match(screen(), /Historical decision/)
    assert.doesNotMatch(screen(), /Warning sent|Reply removed|Message to player/)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    await server.close()
    globalThis.fetch = originalFetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = originalAct
  }
})

test('the appeal queue sends a reasoned decision, preserves history and blocks self review', async () => {
  const originalFetch = globalThis.fetch
  const originalAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const server = await createServer({ envDir: false, server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  const { default: AdminReports } = await server.ssrLoadModule('/src/pages/AdminReports.jsx')
  const { AuthContext } = await server.ssrLoadModule('/src/context/authContext.js')
  const base = { type: 'post', action: 'remove', message: 'Your post was removed.', content: 'Original post text', targetName: 'member',
    reviewNote: 'Reviewed the content.', postTitle: 'Original post', appeal: { status: 'pending', reason: 'Please review my post in context.', submittedAt: '2026-01-01T00:00:00Z' } }
  const selected = { ...base, canReview: true, id: 'one' }
  const appeals = [selected, { ...base, canReview: false, id: 'own' }]
  const report = { ...base, type: 'post', status: 'resolved', reason: 'spam', id: 'one', createdAt: base.appeal.submittedAt }
  const patches = []
  globalThis.fetch = async (url, options) => {
    const path = new URL(url)
    const status = path.searchParams.get('status')
    if (options.method === 'PATCH') {
      assert.equal(path.pathname, '/admin/appeals/post/one')
      const body = JSON.parse(options.body)
      patches.push(body)
      selected.appeal = { ...selected.appeal, ...body, reviewedAt: '2026-01-02T00:00:00Z' }
      report.appealStatus = body.status
      return Response.json(selected.appeal)
    }
    const items = path.pathname === '/admin/appeals'
      ? appeals.filter(item => (item.appeal.status === 'pending') === (status === 'pending'))
      : [report].filter(item => item.status === status)
    return Response.json({ items, total: items.length, page: 1, pageSize: 20 })
  }
  let renderer
  try {
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(MemoryRouter, null,
        React.createElement(AuthContext.Provider, { value: { isAuthenticated: true, token: 'local', user: { id: 'moderator', isAdmin: true } } },
          React.createElement(AdminReports))))
    })
    const click = label => act(async () => renderer.root.findAllByType('button').find(button => button.children.some(child => typeof child === 'string' && child.trim() === label)).props.onClick())
    const select = index => act(async () => renderer.root.findAllByProps({ className: 'moderation-row' })[index].props.onClick())
    const screen = () => JSON.stringify(renderer.toJSON())
    await click('Appeals')
    await select(1)
    assert.match(screen(), /Another administrator must review your appeal/)
    assert.equal(renderer.root.findAllByType('form').length, 0)
    await select(0)
    assert.match(screen(), /Please review my post in context/)
    assert.match(screen(), /Original post text/)
    assert.match(screen(), /The post stays removed/)
    await act(async () => renderer.root.findByProps({ type: 'radio', value: 'overturned' }).props.onChange())
    assert.equal(renderer.root.findByProps({ type: 'submit' }).props.disabled, true)
    const submit = () => act(async () => renderer.root.findByType('form').props.onSubmit({ preventDefault() {} }))
    await submit()
    assert.equal(patches.length, 0)
    await act(async () => renderer.root.findByType('textarea').props.onChange({ target: { value: '  The post complied with the rules.  ' } }))
    await submit()
    assert.deepEqual(patches, [{ status: 'overturned', response: 'The post complied with the rules.' }])
    await click('Reviewed')
    await select(0)
    assert.match(screen(), /Removal overturned/)
    assert.match(screen(), /The post complied with the rules/)
    assert.equal(renderer.root.findAllByType('form').length, 0)
    await click('Reports')
    await click('Resolved')
    await select(0)
    assert.match(screen(), /Removal overturned on appeal/)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    await server.close()
    globalThis.fetch = originalFetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = originalAct
  }
})
