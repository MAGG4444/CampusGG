import test from 'node:test'
import assert from 'node:assert/strict'
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { createServer } from 'vite'

test('the post viewer opens the selected image and cycles through photos in attachment order', async context => {
  const server = await createServer({
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
  })
  const previousActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  let renderer
  try {
    const { PublishedAttachments } = await server.ssrLoadModule('/src/components/PostAttachments.jsx')
    const media = [
      { id: 'first', kind: 'image' }, { id: 'clip', kind: 'video' },
      { id: 'second', kind: 'image' }, { id: 'third', kind: 'image' },
    ]
    const component = items => React.createElement(PublishedAttachments, { media: items })
    const dialog = {
      open: false,
      showModal() { this.open = true },
      close() { this.open = false },
    }
    await act(async () => {
      renderer = TestRenderer.create(component(media), { createNodeMock: node => node.type === 'dialog' ? dialog : null })
    })
    const viewer = () => renderer.root.findByType('dialog')
    const grid = () => renderer.root.findByProps({ className: 'post-media-grid' })
    const imageId = () => viewer().findByType('img').props.src.split('/').pop()
    const click = button => act(async () => button.props.onClick({ currentTarget: { focus() {} } }))
    const press = key => act(async () => viewer().props.onKeyDown({ key, preventDefault() {} }))
    const thumbnails = () => renderer.root.findAllByProps({ 'aria-haspopup': 'dialog' })
    assert.equal(thumbnails().length, 3)
    assert.equal(grid().props['data-count'], 4)
    await click(thumbnails()[1])
    assert.equal(dialog.open, true)
    assert.equal(imageId(), 'second')
    assert.equal(viewer().findByProps({ role: 'status' }).children.join(''), '2 / 3')
    await click(viewer().findByProps({ 'aria-label': 'Next image' }))
    assert.equal(imageId(), 'third')
    await press('ArrowRight')
    assert.equal(imageId(), 'first')
    await click(viewer().findByProps({ 'aria-label': 'Previous image' }))
    assert.equal(imageId(), 'third')
    await press('ArrowLeft')
    assert.equal(imageId(), 'second')

    await context.test('one-finger horizontal swipes navigate while pan, pinch and control taps stay on the photo', async t => {
      const viewport = { scale: 1 }
      const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
      globalThis.window = { visualViewport: viewport }
      t.after(() => {
        if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow)
        else delete globalThis.window
      })
      const photo = { closest: () => null }
      const control = { closest: () => control }
      const point = (clientX, clientY, identifier = 1) => ({ clientX, clientY, identifier })
      const origin = point(100, 100)
      const start = (touches, target = photo) => act(async () => {
        viewer().props.onTouchStart({ target, touches, changedTouches: touches })
      })
      const end = lastPoint => act(async () => {
        viewer().props.onTouchEnd({ target: photo, touches: [], changedTouches: [lastPoint], cancelable: true, preventDefault() {} })
      })
      await start([origin])
      await end(point(38, 105))
      assert.equal(imageId(), 'third')
      await start([origin])
      await end(point(180, 95))
      assert.equal(imageId(), 'second')
      for (const endpoint of [point(88, 100), point(25, 230), point(20, 100, 2)]) {
        await start([origin])
        await end(endpoint)
        assert.equal(imageId(), 'second')
      }
      await start([origin])
      await start([origin, point(110, 100, 2)])
      await end(point(20, 100))
      assert.equal(imageId(), 'second')
      await start([origin])
      await act(async () => viewer().props.onTouchCancel())
      await end(point(20, 100))
      assert.equal(imageId(), 'second')
      await start([origin], control)
      await end(point(20, 100))
      assert.equal(imageId(), 'second')
      viewport.scale = 2
      await start([origin])
      await end(point(20, 100))
      assert.equal(imageId(), 'second')
    })

    await click(viewer().findByProps({ 'aria-label': 'Close image viewer' }))
    assert.equal(dialog.open, false)
    await act(async () => viewer().props.onClose())
    await act(async () => renderer.update(component(media.filter(item => item.kind === 'image'))))
    assert.equal(grid().props['data-count'], 3)
    assert.equal(grid().props['data-three-images'], true)
    await act(async () => renderer.update(component(media.slice(0, 3))))
    assert.equal(grid().props['data-three-images'], undefined)
    await act(async () => renderer.update(component(media.slice(0, 2))))
    await click(thumbnails()[0])
    assert.equal(imageId(), 'first')
    assert.equal(viewer().findAllByProps({ 'aria-label': 'Next image' }).length, 0)
    assert.equal(viewer().findAllByProps({ 'aria-label': 'Previous image' }).length, 0)

    const id = 'eed9871f-24f2-448f-8eb9-ab33ef18d893'
    const combined = [{ id, kind: 'image', placement: 'body' }, media[0]]
    await act(async () => renderer.update(React.createElement(PublishedAttachments, {
      media: combined, content: `![The rotation](/forum/media/${id})`, contentFormat: 'markdown',
    })))
    assert.equal(grid().props['data-count'], 1)
    await click(renderer.root.findByProps({ 'aria-label': 'Enlarge image: The rotation' }))
    assert.equal(imageId(), id)
    await press('ArrowRight')
    assert.equal(imageId(), 'first')
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    globalThis.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment
    await server.close()
  }
})
