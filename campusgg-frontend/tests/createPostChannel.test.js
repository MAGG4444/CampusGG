import test from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { createServer } from 'vite'
import { readFile } from 'node:fs/promises'
import { draftDefaults } from '../src/utils/draftStorage.js'

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
const tick = () => new Promise(resolve => setTimeout(resolve, 0))

test('post editor requires a channel and submits the route channel', async () => {
  const oldFetch = globalThis.fetch
  const oldAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  globalThis.__postTest = { slug: 'valorant', navigate: [], defaults: draftDefaults.post }
  globalThis.fetch = async () => ({ ok: true, json: async () => [{ id: 'valorant', slug: 'valorant', name: 'Valorant', aliases: ['valorant'] }] })
  const server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  let renderer
  try {
    let source = (await server.transformRequest('/src/pages/CreatePost.jsx')).code
    const replace = (from, to) => { source = source.replace(JSON.stringify(from), JSON.stringify(to)) }
    for (const name of ['PostBodyEditor', 'PostTags', 'PostAttachments']) {
      const path = `/src/components/${name}.jsx`
      globalThis.__postTest[name] = await server.ssrLoadModule(path)
      replace(path, moduleUrl(name === 'PostAttachments'
        ? 'export const AttachmentEditor = globalThis.__postTest.PostAttachments.AttachmentEditor'
        : `export default globalThis.__postTest.${name}.default`))
    }
    for (const name of ['postComposition', 'postDraftMedia']) {
      replace(`/src/utils/${name}.js`, new URL(`../src/utils/${name}.js`, import.meta.url).href)
    }
    replace('/src/components/ChannelLogo.jsx', moduleUrl('export default function Logo(){return null}'))
    replace('/src/components/ForumSelect.jsx', moduleUrl('export default function ForumSelect(){return null}'))
    replace('/src/context/forumChannelsContext.js', moduleUrl('export const useForumChannels=()=>({channels:[{id:"valorant",slug:"valorant",name:"Valorant",aliases:["valorant"]}],error:"",retry:()=>{}})'))
    replace('/src/hooks/useInfiniteForumFeed.js', moduleUrl('export const invalidateForumFeedCache=()=>{}'))
    replace('/node_modules/react/index.js', import.meta.resolve('react'))
    replace('/node_modules/react/jsx-dev-runtime.js', import.meta.resolve('react/jsx-dev-runtime'))
    replace('/node_modules/lucide-react/dist/esm/lucide-react.mjs', import.meta.resolve('lucide-react'))
    replace('/node_modules/react-router-dom/dist/index.mjs', moduleUrl(`import React from ${JSON.stringify(import.meta.resolve('react'))}; export const useParams=()=>({slug:globalThis.__postTest.slug}); export const useLocation=()=>({search:'',state:null}); export const useNavigate=()=>path=>globalThis.__postTest.navigate.push(path); export const Link=p=>React.createElement('a',{href:p.to,className:p.className},p.children)`))
    replace('/src/utils/myContentNavigation.js', moduleUrl("export const draftEditorReturnTo=(_location,fallback)=>fallback"))
    replace('/src/context/useAuth.js', moduleUrl("export const useAuth=()=>({token:'token'})"))
    replace('/src/hooks/useDraftEditor.js', moduleUrl(`import React from ${JSON.stringify(import.meta.resolve('react'))}; export function useDraftEditor(type,publishing,initial) { const [formData,setFormData]=React.useState({...globalThis.__postTest.defaults, title:'Test title', content:'Text', ...initial, ...globalThis.__postTest.draft}); return {formData,setFormData,statusMessage:'',setStatusMessage:()=>{},blocked:false,hasSavedDraft:Boolean(globalThis.__postTest.draft),save:()=>{},discard:()=>true,completePublish:()=>{},navigationBlocker:{state:'unblocked'}} }`))
    replace('/src/components/DraftNavigationDialog.jsx', moduleUrl('export default function Dialog(){return null}'))
    replace('/src/api/forum.js', moduleUrl("export async function createForumPost(payload){globalThis.__postTest.payload=payload;globalThis.__postTest.calls=(globalThis.__postTest.calls||0)+1;if(globalThis.__postTest.pending)await globalThis.__postTest.pending;return {id:'post-id'}}"))
    source = source.replace(/import ".*?\.css";/g, '')
    source = source.replace(/import logo from [^;]+;/, 'const logo="logo";')
    const { default: CreatePost } = await import(moduleUrl(source))
    await act(async () => { renderer = TestRenderer.create(React.createElement(CreatePost)); await tick() })
    assert.equal(renderer.root.findAllByType('h1').length, 0)
    const header = renderer.root.findByProps({ className: 'create-post-header' })
    assert.deepEqual(header.children.map(child => child.props.className), ['back-button create-post-back-button', 'create-post-title-main', 'create-post-channel-control', 'editor-drafts-link'])
    assert.equal(header.findByProps({ id: 'post-title' }).props.placeholder, 'Type a title')
    assert.equal(header.findByProps({ id: 'post-title' }).props.value, 'Test title')
    const button = label => renderer.root.findAllByType('button').find(node => node.children.includes(label))
    assert.equal(button('Rich text').props['aria-pressed'], true)
    const upload = renderer.root.findByProps({ type: 'file' })
    assert.equal(upload.props.multiple, true)
    assert.deepEqual(upload.props.accept.split(','), ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'])
    assert.equal(renderer.root.findAllByType('label').find(label => label.props.htmlFor === 'post-content').children.join(''), 'Body')
    assert.equal(renderer.root.findAllByType('a').find((link) => link.props.className === 'editor-drafts-link').props.href, '/my-content?tab=drafts')
    const fixed = header.findByProps({ className: 'create-post-fixed-channel' })
    assert.equal(fixed.findByProps({ className: 'sr-only' }).children.join(''), 'Post channel: ')
    assert.equal(fixed.findByProps({ small: true }).props.channel.slug, 'valorant')
    assert.ok(fixed.findAllByType('span').some(span => span.children.includes('Valorant')))
    assert.equal(header.findAllByProps({ id: 'post-channel' }).length, 0)
    await act(async () => header.findByProps({ id: 'post-title' }).props.onChange({ target: { value: 'Updated title' } }))
    let resolvePublish
    globalThis.__postTest.pending = new Promise(resolve => { resolvePublish = resolve })
    await act(async () => { const submit = renderer.root.findByType('form').props.onSubmit; void submit({ preventDefault() {} }); void submit({ preventDefault() {} }) })
    assert.equal(globalThis.__postTest.calls, 1)
    await act(async () => { resolvePublish(); await globalThis.__postTest.pending })
    globalThis.__postTest.pending = null
    assert.equal(globalThis.__postTest.payload.title, 'Updated title')
    assert.equal(globalThis.__postTest.payload.channelSlug, 'valorant')
    assert.equal(globalThis.__postTest.navigate.at(-1), '/forum/post-id')
    await act(async () => { renderer.unmount() })
    globalThis.__postTest.slug = undefined
    await act(async () => { renderer = TestRenderer.create(React.createElement(CreatePost)); await tick() })
    const fields = renderer.root.findByProps({ className: 'create-post-header' })
    assert.equal(renderer.root.findByProps({ id: 'post-title' }).props.value, 'Test title')
    const picker = () => fields.findByProps({ id: 'post-channel' }).props
    assert.equal(picker().required, true)
    assert.equal(picker().label, 'Post channel')
    assert.equal(picker().value, '')
    assert.deepEqual(picker().options.map(option => option.value), ['valorant'])
    assert.equal(renderer.root.findByProps({ type: 'submit' }).props.disabled, true)
    assert.equal(button('Add tags'), undefined)
    await act(async () => picker().onValueChange('valorant'))
    assert.equal(picker().options.find(option => option.value === '').label, 'Clear selection')
    await act(async () => picker().onValueChange(''))
    assert.equal(renderer.root.findByProps({ type: 'submit' }).props.disabled, true)
    assert.equal(button('Add tags'), undefined)
    await act(async () => picker().onValueChange('valorant'))
    await act(async () => button('Add tags').props.onClick())
    await act(async () => button('Strategy').props.onClick())
    await act(async () => button('Markdown').props.onClick())
    await act(async () => renderer.root.findByProps({ id: 'post-content' }).props.onChange({ target: { value: '' } }))
    await act(async () => button('Add link').props.onClick())
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Attached link' }).props.onChange({ target: { value: 'https://example.com/guide' } }))
    assert.equal(picker().value, 'valorant')
    assert.equal(renderer.root.findByProps({ type: 'submit' }).props.disabled, false)
    await act(async () => { await renderer.root.findByType('form').props.onSubmit({ preventDefault() {} }) })
    assert.equal(globalThis.__postTest.payload.channelSlug, 'valorant')
    assert.deepEqual(globalThis.__postTest.payload.tags, ['Strategy'])
    assert.equal(globalThis.__postTest.payload.linkUrl, 'https://example.com/guide')
    assert.equal(globalThis.__postTest.payload.contentFormat, 'markdown')
    await act(async () => { renderer.unmount() })
    globalThis.__postTest.draft = { channelSlug: '', game: 'Valorant' }
    await act(async () => { renderer = TestRenderer.create(React.createElement(CreatePost)); await tick() })
    assert.equal(renderer.root.findByProps({ id: 'post-channel' }).props.value, 'valorant')
    await act(async () => renderer.root.findByProps({ id: 'post-channel' }).props.onValueChange(''))
    assert.equal(renderer.root.findByProps({ id: 'post-channel' }).props.value, '')
    await act(async () => { renderer.unmount() })
    globalThis.__postTest.draft = { channelSlug: '', game: 'unknown legacy game' }
    await act(async () => { renderer = TestRenderer.create(React.createElement(CreatePost)); await tick() })
    assert.equal(renderer.root.findByProps({ id: 'post-channel' }).props.value, '')
    assert.equal(renderer.root.findByProps({ type: 'submit' }).props.disabled, true)
    await act(async () => { renderer.unmount() })
  } finally {
    globalThis.fetch = oldFetch
    globalThis.IS_REACT_ACT_ENVIRONMENT = oldAct
    delete globalThis.__postTest
    await server.close()
  }
})

test('editor uses borderless writing fields and outlined drafts link', async () => {
  const css = await readFile(new URL('../src/pages/CreatePost.css', import.meta.url), 'utf8')
  assert.match(css, /\.create-post-header\s*\{[^}]*display:\s*flex/)
  assert.match(css, /\.create-post-title-main\s*\{[^}]*min-width:\s*0;\s*flex:\s*1/)
  assert.match(css, /\.create-post-channel-control\s*\{[^}]*flex:\s*0 1 190px/)
  assert.match(css, /@container \(max-width: 620px\)[\s\S]*?\.create-post-header\s*\{\s*flex-wrap:\s*wrap/)
  assert.match(css, /\.create-post-header \.editor-drafts-link:visited\s*\{[^}]*border-color:\s*var\(--border-strong\)/)
  assert.match(css, /\.create-post-page \.create-title-input\s*\{[^}]*border:\s*0;[^}]*background:\s*transparent;[^}]*color:\s*var\(--gold-bright\)/)
  assert.match(css, /\.create-post-page \.create-post-content-input\s*\{[^}]*border:\s*0;[^}]*background:\s*transparent/)
  assert.match(css, /\.create-post-page \.create-title-input:-webkit-autofill\s*\{[^}]*-webkit-text-fill-color:\s*var\(--gold-bright\)/)
  for (const selector of ['create-title-input', 'create-post-content-input']) {
    assert.match(css, new RegExp(`\\.create-post-page \\.${selector}:focus-visible\\s*\\{[^}]*outline:\\s*none;[^}]*box-shadow:`))
  }
  for (const selector of ['create-title-input', 'create-post-content-input']) {
    assert.match(css, new RegExp(`\\.create-post-page \\.${selector}:focus-visible\\s*\\{[^}]*box-shadow:\\s*none`))
    assert.doesNotMatch(css.match(new RegExp(`\\.create-post-page \\.${selector}:focus-visible\\s*\\{([^}]*)\\}`))[1], /text-decoration|border|background|color/)
    assert.doesNotMatch(css, new RegExp(`\\.${selector}:focus-visible::placeholder`))
    assert.doesNotMatch(css, new RegExp(`:has\\(> \\.${selector}:focus-visible\\)::after`))
  }
  assert.match(css, /\.create-post-content-group\s*\{[^}]*border-top:\s*1px solid var\(--border\)/)
  assert.doesNotMatch(css.match(/\.create-post-actions\s*\{([^}]*)\}/)[1], /border-top/)
  const sharedCss = await readFile(new URL('../src/pages/CreateLobby.css', import.meta.url), 'utf8')
  assert.match(sharedCss, /\.create-actions\s*\{[^}]*border-top:\s*1px solid var\(--border\)/)
})
