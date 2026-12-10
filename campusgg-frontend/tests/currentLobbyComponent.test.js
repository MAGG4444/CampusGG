import test from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import React, { act } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import TestRenderer from 'react-test-renderer'
import { createServer } from 'vite'

test('lobby conflicts identify both rooms and keep the three actions distinct', async () => {
  const previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  let renderer
  try {
    async function load(path, replace = source => source) {
      const result = await server.transformRequest(path)
      const source = replace(result.code)
        .replace('"/node_modules/react/jsx-dev-runtime.js"', JSON.stringify(import.meta.resolve('react/jsx-dev-runtime')))
        .replace('"/node_modules/lucide-react/dist/esm/lucide-react.mjs"', JSON.stringify(import.meta.resolve('lucide-react')))
        .replace(/import ".*?\.css";/g, '')
      return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
    }
    const stub = `data:text/javascript;base64,${Buffer.from('export default function Modal(props) { return props.children }').toString('base64')}`
    const { default: Modal } = await import(stub)
    const { default: Dialog } = await load('/src/components/CurrentLobbyDialog.jsx', source =>
      source.replace('"/src/components/ConfirmationModal.jsx"', JSON.stringify(stub)))
    const confirmation = { currentLobbyId: 'lobby-id', currentLobbyName: 'Squad', destinationName: 'Other room' }
    const actions = []
    for (const mode of ['join', 'create']) {
      const creating = mode === 'create'
      for (const consequence of ['leave', 'transfer', 'close']) {
        const props = {
          confirmation: { ...confirmation, consequence },
          ...(creating && { mode: 'create', destinationName: 'New room' }),
          onCancel: () => actions.push('cancel'), onSwitch: () => actions.push('switch'),
          onView: id => actions.push(id),
        }
        const element = React.createElement(Dialog, props)
        await act(async () => {
          if (renderer) renderer.update(element)
          else renderer = TestRenderer.create(element)
        })
        const modal = renderer.root.findByType(Modal).props
        const rooms = renderer.root.findAllByType('dl')
        assert.deepEqual(
          rooms.map(room => room.findByType('dd').children.join('')),
          ['Squad', creating ? 'New room' : 'Other room'],
        )
        const view = renderer.root.findByType('button')
        assert.equal(rooms[0].parent.findByType('button'), view)
        assert.ok(view.children.includes(creating ? 'Save draft & view' : 'View lobby'))
        const notice = renderToStaticMarkup(modal.message)
        if (consequence === 'transfer') assert.match(notice, /host/i)
        if (consequence === 'close') assert.match(notice, /chat history/i)
        if (consequence === 'leave') assert.doesNotMatch(notice, /host|chat history/i)
        assert.equal(Boolean(modal.destructive), consequence === 'close')
        assert.equal(modal.confirmLabel, `${consequence === 'close' ? 'Close' : 'Leave'} & ${mode}`)
        assert.equal(modal.cancelLabel, creating ? 'Keep editing' : 'Stay here')
        view.props.onClick()
        modal.onCancel()
        modal.onConfirm()
        assert.deepEqual(actions.splice(0), ['lobby-id', 'cancel', 'switch'])
        await act(async () => renderer.update(React.createElement(Dialog, { ...props, busy: true, error: 'Unable to switch.' })))
        assert.equal(renderer.root.findByType('button').props.disabled, true)
        const pending = renderer.root.findByType(Modal).props
        assert.equal(pending.busy, true)
        assert.equal(pending.error, 'Unable to switch.')
      }
    }
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct
    await server.close()
  }
})
