import test from 'node:test'
import assert from 'node:assert/strict'
import React, { act } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import TestRenderer from 'react-test-renderer'
import { createServer } from 'vite'
import { formatPostSelection, safePostLink } from '../src/utils/postMarkdown.js'

test('formatting preserves surrounding text and formats complete selected lines', () => {
  const bold = formatPostSelection('play Valorant tonight', 5, 13, 'bold')
  assert.equal(bold.value, 'play **Valorant** tonight')
  assert.equal(bold.value.slice(bold.start, bold.end), 'Valorant')
  const list = formatPostSelection('Intro\nAim\nTeamwork\nNext', 7, 19, 'ordered')
  assert.equal(list.value, 'Intro\n1. Aim\n2. Teamwork\nNext')
  assert.equal(formatPostSelection('a`b', 0, 3, 'code').value, '``a`b``')
  const link = formatPostSelection('notes', 0, 5, 'link', 'https://example.com/guide')
  assert.equal(link.value, '[notes](<https://example.com/guide>)')
  assert.equal(safePostLink('//example.com/test'), '')
  assert.equal(formatPostSelection('notes', 0, 5, 'link', 'file:///notes'), null)
})

test('post preview renders formatting, reveals spoilers, and keeps legacy text literal', async () => {
  const server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  const oldAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  let renderer
  try {
    const { default: PostBody } = await server.ssrLoadModule('/src/components/PostBody.jsx')
    const markup = (content, contentFormat, props = {}) => renderToStaticMarkup(React.createElement(PostBody, { content, contentFormat, ...props }))
    assert.match(markup('**guide**', 'plain'), /\*\*guide\*\*/)
    const value = '## Guide\n\n**play** *again* ~~today~~ :sup[2] [notes](https://example.com/)\n\n| Game | Mode |\n| --- | --- |\n| Portal | Co-op |'
    const html = markup(value, 'markdown')
    for (const tag of ['h2', 'strong', 'em', 'del', 'sup', 'table']) assert.ok(html.includes(`<${tag}>`), tag)
    assert.match(html, /href="https:\/\/example.com\/"/)
    const literal = markup('<i>text</i> [notes](file:///notes) ![Poster](https://example.com/poster.png)', 'markdown')
    assert.doesNotMatch(literal, /<i>|<img|href=/)
    assert.match(literal, /Poster/)
    const id = 'a242c65c-c88c-49b4-a413-29e535a4a2ad'
    const body = `Before\n\n![Blue lane](/forum/media/${id})\n\nAfter`
    const media = [{ id, kind: 'image', placement: 'body' }]
    const published = markup(body, 'markdown', { media, onOpenImage() {} })
    assert.match(published, /Before<\/p>\s*<figure[^>]*><button[^>]*aria-haspopup="dialog"/)
    assert.match(published, /<img[^>]*alt="Blue lane"[^>]*\/><\/button><\/figure>\s*<p>After/)
    assert.match(markup(body, 'markdown', { media, imageSources: { [id]: 'blob:local-preview' } }), /src="blob:local-preview"/)
    for (const entries of [[], [{ id, kind: 'image' }], [{ id, kind: 'video', placement: 'body' }]]) {
      assert.doesNotMatch(markup(body, 'markdown', { media: entries }), /<img|<figure/)
    }
    await act(async () => { renderer = TestRenderer.create(React.createElement(PostBody, { content: ':spoiler[Final boss]', contentFormat: 'markdown' })) })
    assert.doesNotMatch(JSON.stringify(renderer.toJSON()), /Final boss/)
    await act(async () => renderer.root.findByType('button').props.onClick())
    assert.match(JSON.stringify(renderer.toJSON()), /Final boss/)
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    globalThis.IS_REACT_ACT_ENVIRONMENT = oldAct
    await server.close()
  }
})

test('rich text opens by default and Markdown tools preserve selection, links and preview', async () => {
  const server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  const oldAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  let renderer
  try {
    const { default: Editor } = await server.ssrLoadModule('/src/components/PostBodyEditor.jsx')
    function Form() {
      const [value, setValue] = React.useState('Team play')
      const [contentFormat, setContentFormat] = React.useState('plain')
      return React.createElement(Editor, { value, contentFormat, onChange: (text, format) => {
        setValue(text)
        if (format) setContentFormat(format)
      } })
    }
    const textarea = { selectionStart: 0, selectionEnd: 4, focus() {}, setSelectionRange(start, end) {
      this.selectionStart = start
      this.selectionEnd = end
    } }
    await act(async () => { renderer = TestRenderer.create(React.createElement(Form), {
      createNodeMock: element => element.type === 'textarea' ? textarea : { focus() {} },
    }) })
    const click = props => act(async () => renderer.root.findByProps(props).props.onClick())
    const body = () => renderer.root.findByType('textarea').props.value
    const switchTo = mode => act(async () => renderer.root.findAllByType('button').find(button => button.children.some(child => typeof child === 'string' && child.trim() === mode)).props.onClick())
    assert.equal(renderer.root.findAllByType('button').find(button => button.children.includes('Rich text')).props['aria-pressed'], true)
    await switchTo('Preview')
    assert.equal(renderer.root.findByProps({ className: 'post-body-plain' }).children.join(''), 'Team play')
    await switchTo('Markdown')
    await click({ 'aria-label': 'Bold' })
    assert.equal(body(), '**Team** play')
    await click({ 'aria-label': 'Insert link', type: 'button' })
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Link URL' }).props.onChange({ target: { value: 'https://example.com/' } }))
    const insert = renderer.root.findAllByType('button').find(button => button.children.includes('Insert'))
    await act(async () => insert.props.onClick())
    assert.equal(body(), '**[Team](<https://example.com/>)** play')
    await click({ 'aria-label': 'More formatting' })
    assert.ok(renderer.root.findByProps({ 'aria-label': 'Code block' }))
    await switchTo('Preview')
    assert.equal(renderer.root.findByType('strong').findByType('a').props.href, 'https://example.com/')
    await switchTo('Markdown')
    assert.equal(body(), '**[Team](<https://example.com/>)** play')
  } finally {
    if (renderer) await act(async () => renderer.unmount())
    globalThis.IS_REACT_ACT_ENVIRONMENT = oldAct
    await server.close()
  }
})
