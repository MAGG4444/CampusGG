import test from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import React, { act, useContext } from 'react'
import TestRenderer from 'react-test-renderer'
import { createServer } from 'vite'

function storage() {
  const data = new Map()
  return {
    get length() { return data.size },
    key: i => [...data.keys()][i] ?? null,
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  }
}

test('account deletion requires the current password and clears only the deleted account after confirmation', async () => {
  const server = await createServer({ envDir: false, server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  const globals = Object.fromEntries(['window', 'document', 'localStorage', 'sessionStorage', 'fetch', 'IS_REACT_ACT_ENVIRONMENT'].map(key => [key, globalThis[key]]))
  let renderer
  try {
    const { AuthProvider } = await server.ssrLoadModule('/src/context/AuthContext.jsx')
    const { AuthContext } = await server.ssrLoadModule('/src/context/authContext.js')
    const { NotificationContext } = await server.ssrLoadModule('/src/components/notifications/notificationContext.js')
    const { default: DeleteAccount } = await server.ssrLoadModule('/src/components/DeleteAccount.jsx')
    const user = { id: 'alice', username: 'alice', email: 'alice@example.edu' }
    const claims = Buffer.from(JSON.stringify({ sub: user.id, iat: 1, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
    const token = 'fixture.' + claims + '.fixture'
    globalThis.document = new EventTarget()
    globalThis.window = Object.assign(new EventTarget(), { document, setTimeout, clearTimeout })
    globalThis.sessionStorage = storage()
    globalThis.localStorage = storage()
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    sessionStorage.setItem('campusgg-auth', JSON.stringify({ user, token }))
    localStorage.setItem('campusgg-draft:v1:alice:one', 'private post')
    localStorage.setItem('campusgg-draft:v1:alice:two', 'private lobby')
    localStorage.setItem('campusgg-draft:v1:alice2:one', 'separate account')
    localStorage.setItem('campusgg-theme', 'light')
    const sent = []
    const notifications = []
    globalThis.fetch = async (url, options) => {
      assert.ok(url.endsWith('/users/me'))
      if (!options.method) return Response.json(user)
      assert.equal(options.method, 'DELETE')
      assert.equal(options.headers.Authorization, 'Bearer ' + token)
      sent.push(JSON.parse(options.body))
      return sent.length === 1 ? Response.json({ message: 'Incorrect password.' }, { status: 403 }) : new Response(null, { status: 204 })
    }
    function Account() {
      const auth = useContext(AuthContext)
      return auth.user ? React.createElement(DeleteAccount, { username: auth.user.username, onDelete: auth.deleteAccount }) : 'Signed out'
    }
    const createNodeMock = () => ({ focus() {}, close() {}, showModal() {} })
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(NotificationContext.Provider, { value: { addNotification: item => notifications.push(item) } },
        React.createElement(AuthProvider, { onExpired: () => assert.fail('A password error is not an expired session') }, React.createElement(Account))), { createNodeMock })
    })
    const trigger = () => renderer.root.findByProps({ 'aria-haspopup': 'dialog' })
    const type = value => act(async () => renderer.root.findByType('input').props.onChange({ target: { value } }))
    const submit = () => act(async () => renderer.root.findByType('form').props.onSubmit({ preventDefault() {} }))
    await act(async () => trigger().props.onClick())
    assert.equal(renderer.root.findByProps({ type: 'submit' }).props.disabled, true)
    await type('cancelled attempt')
    await act(async () => renderer.root.findByProps({ className: 'confirmation-modal-cancel' }).props.onClick())
    assert.equal(sent.length, 0)
    await act(async () => trigger().props.onClick())
    assert.equal(renderer.root.findByType('input').props.value, '')
    await type('wrong')
    await submit()
    assert.match(JSON.stringify(renderer.toJSON()), /Incorrect password/)
    assert.ok(sessionStorage.getItem('campusgg-auth'))
    assert.equal(localStorage.length, 4)
    await type(' correct password ')
    await submit()
    assert.deepEqual(sent, [{ password: 'wrong' }, { password: ' correct password ' }])
    assert.equal(renderer.toJSON(), 'Signed out')
    assert.equal(sessionStorage.getItem('campusgg-auth'), null)
    assert.equal(sessionStorage.getItem('campusgg-last-activity'), null)
    assert.equal(localStorage.length, 2)
    assert.equal(localStorage.getItem('campusgg-draft:v1:alice2:one'), 'separate account')
    assert.equal(localStorage.getItem('campusgg-theme'), 'light')
    assert.equal(notifications.at(-1).type, 'success')
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    for (const [key, value] of Object.entries(globals)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
    await server.close()
  }
})
