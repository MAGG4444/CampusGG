import test from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { createServer } from 'vite'

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`

test('lobby creation offers to keep editing, save and return, or leave and publish', async () => {
  const oldAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const form = { lobbyName: 'New lobby', details: '', game: 'Valorant', visibility: 'private', tags: ['Casual'], neededRoles: [], participantLimit: 'unlimited' }
  const conflict = { currentLobbyId: 'current', currentLobbyName: 'Current lobby', consequence: 'transfer' }
  const requests = []
  const destinations = []
  const saved = []
  globalThis.__lobbyCreateTest = {
    form, requests, destinations, saved,
    response: async body => body.confirmation
      ? { status: 201, ok: true, json: async () => ({ id: 'new' }) }
      : { status: 409, ok: false, json: async () => ({ confirmation: conflict }) },
  }
  const server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  let renderer
  try {
    let source = (await server.transformRequest('/src/pages/CreateLobby.jsx')).code
    const replace = (path, target) => { source = source.replace(JSON.stringify(path), JSON.stringify(target)) }
    const react = import.meta.resolve('react')
    const emptyComponent = moduleUrl('export default function Empty(){return null}')
    replace('/node_modules/react/index.js', react)
    replace('/node_modules/react/jsx-dev-runtime.js', import.meta.resolve('react/jsx-dev-runtime'))
    replace('/node_modules/lucide-react/dist/esm/lucide-react.mjs', import.meta.resolve('lucide-react'))
    replace('/node_modules/react-router-dom/dist/index.mjs', moduleUrl("export const useLocation=()=>({search:''}); export const useNavigate=()=>path=>globalThis.__lobbyCreateTest.destinations.push(path); export const Link=()=>null"))
    replace('/src/api/request.js', moduleUrl('export const apiFetch=async (_path,options)=>{const body=JSON.parse(options.body); const fixture=globalThis.__lobbyCreateTest; fixture.requests.push(body); return fixture.response(body)}'))
    replace('/src/context/useAuth.js', moduleUrl("export const useAuth=()=>({token:'token'})"))
    replace('/src/hooks/useDraftEditor.js', moduleUrl("export const useDraftEditor=()=>{const fixture=globalThis.__lobbyCreateTest;return {formData:fixture.form,statusMessage:'',setStatusMessage(){},saveAndNavigate(navigate){fixture.saved.push(fixture.form);navigate();return true},completePublish(){}}}"))
    replace('/src/components/ConfirmationModal.jsx', moduleUrl('export default function Modal(){return null}'))
    for (const path of ['/src/components/DraftNavigationDialog.jsx', '/src/components/LobbyFormFields.jsx']) {
      replace(path, emptyComponent)
    }
    for (const name of ['myContentNavigation', 'lobbyForm', 'lobbyCapacity', 'profile']) {
      replace(`/src/utils/${name}.js`, new URL(`../src/utils/${name}.js`, import.meta.url).href)
    }
    source = source.replace(/import ".*?\.css";/g, '')
    const { default: CreateLobby } = await import(moduleUrl(source))
    await act(async () => { renderer = TestRenderer.create(React.createElement(CreateLobby)) })
    const dialogs = () => renderer.root.findAll(node => node.type?.name === 'Modal')
    const submit = () => renderer.root.findByType('form').props.onSubmit({ preventDefault() {} })
    await act(async () => submit())
    const message = dialogs()[0].props.message.props.children
    assert.equal(message[1].props.children, 'Current lobby')
    assert.match(message.at(-1), /host ownership will transfer/)
    assert.equal(requests.length, 1)
    assert.equal(Object.hasOwn(requests[0], 'confirmation'), false)
    await act(async () => dialogs()[0].props.onCancel())
    assert.equal(dialogs().length, 0)
    assert.equal(requests.length, 1)
    await act(async () => submit())
    await act(async () => dialogs()[0].props.secondaryAction.onClick())
    assert.deepEqual(saved, [form])
    assert.deepEqual(destinations, ['/lobby/current'])
    assert.equal(requests.length, 2)
    await act(async () => dialogs()[0].props.onConfirm())
    assert.deepEqual(requests[2], {
      ...requests[0],
      confirmation: { currentLobbyId: 'current', consequence: 'transfer' },
    })
    assert.equal(requests[2].visibility, 'private')
    assert.equal(Object.hasOwn(requests[2], 'details'), false)
    assert.deepEqual(destinations, ['/lobby/current', '/lobby'])
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    globalThis.IS_REACT_ACT_ENVIRONMENT = oldAct
    delete globalThis.__lobbyCreateTest
    await server.close()
  }
})
