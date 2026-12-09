import test from 'node:test'
import assert from 'node:assert/strict'
import React, { act, createElement as h } from 'react'
import TestRenderer from 'react-test-renderer'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { createServer } from 'vite'

test('guests sign in before editing and return to the requested creator', async t => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null } })
  t.after(() => server.close())
  const { default: Guard } = await server.ssrLoadModule('/src/components/CreationGuard.jsx')
  const { default: SignIn } = await server.ssrLoadModule('/src/pages/SignIn.jsx')
  const { AuthContext } = await server.ssrLoadModule('/src/context/authContext.js')
  const oldStorage = globalThis.sessionStorage
  const oldAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { removeItem() {} } })
  t.after(() => {
    Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: oldStorage })
    globalThis.IS_REACT_ACT_ENVIRONMENT = oldAct
  })

  for (const pathname of ['/create-lobby', '/create-post', '/forum/channel/valorant/create-post']) {
    const initial = { pathname, search: '?draft=1', hash: '#editor', state: { from: '/drafts' } }
    const router = createMemoryRouter([
      { element: h(Guard), children: [{ path: pathname, element: h('textarea') }] },
      { path: '/signin', element: h(SignIn) },
    ], { initialEntries: [initial] })
    function Session() {
      const [isAuthenticated, setAuthenticated] = React.useState(false)
      return h(AuthContext.Provider, { value: {
        isAuthenticated, signIn: async () => setAuthenticated(true),
      } }, h(RouterProvider, { router }))
    }

    let view
    try {
      await act(async () => { view = TestRenderer.create(h(Session)) })
      assert.equal(router.state.location.pathname, '/signin')
      assert.equal(view.root.findAllByType('textarea').length, 0)
      assert.match(view.root.findByProps({ className: 'signin-intro' }).children[0],
        pathname === '/create-lobby' ? /create a lobby/ : /create a post/)
      await act(async () => {
        view.root.findByProps({ name: 'email' }).props.onChange({ target: { value: 'test@example.edu' } })
        view.root.findByProps({ name: 'password' }).props.onChange({ target: { value: 'test' } })
      })
      await act(async () => view.root.findByType('form').props.onSubmit({
        preventDefault() {}, currentTarget: { elements: { namedItem: () => ({ validity: { valid: true } }) } },
      }))
      const { pathname: path, search, hash, state } = router.state.location
      assert.deepEqual({ pathname: path, search, hash, state }, initial)
      assert.equal(view.root.findAllByType('textarea').length, 1)
    } finally {
      await act(async () => view?.unmount())
      router.dispose()
    }
  }
})
