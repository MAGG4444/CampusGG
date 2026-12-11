import test from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { createServer } from 'vite'
import { readFile } from 'node:fs/promises'

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
const tick = () => new Promise(resolve => setTimeout(resolve, 0))

test('post detail renders compact discussion, permissions and navigation', async t => {
  const oldAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  const oldDocument = globalThis.document
  const oldWindow = globalThis.window
  const oldFetch = globalThis.fetch
  const session = new Map()
  function scrollTarget(property) {
    return Object.assign(new EventTarget(), {
      [property]: 0,
      scrollTo({ top }) {
        this[property] = top
        this.dispatchEvent(new Event('scroll'))
      },
    })
  }
  globalThis.window = Object.assign(scrollTarget('scrollY'), {
    matchMedia: () => ({ matches: true }),
    sessionStorage: {
      getItem: key => session.get(key) ?? null,
      setItem: (key, value) => session.set(key, value),
      removeItem: key => session.delete(key),
    },
  })
  const listeners = new Map()
  globalThis.document = { documentElement: { style: {} }, addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) }
  let focused = false
  const menuNode = { open: false, contains: target => target === 'inside', querySelector: () => ({ focus: () => { focused = true } }) }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const story = scrollTarget('scrollTop')
  const discussion = scrollTarget('scrollTop')
  let backFocus
  const bodyInput = { selectionEnd: 0, focus() {}, setSelectionRange(_start, end) { this.selectionEnd = end } }
  const nodes = {
    'create-post-content-input': bodyInput,
    'post-back-button': { focus: options => { backFocus = options } },
    'post-detail-story': story,
    'post-detail-discussion': discussion,
    'post-more-menu': menuNode,
  }
  const rendererOptions = { createNodeMock: element => nodes[element.props.className] ?? null }
  globalThis.__detail = { owner: true, comments: [], recommendationRequests: 0, content: 'Short post\nSecond line', navigation: [] }
  const originalImage = { id: 'original-image', kind: 'image' }
  const uploadedImage = { id: 'new-image', kind: 'image' }
  const originalLink = 'https://example.com/old'
  globalThis.__detail.fields = { tags: ['Guide'], linkUrl: originalLink, media: [originalImage], hasImage: true }
  const removedMedia = []
  globalThis.fetch = async (url, options = {}) => {
    if (url.endsWith('/forum/media') && options.method === 'POST') {
      assert.equal(options.body.get('file').type, 'image/png')
      return Response.json(globalThis.__detail.uploadedImage || uploadedImage)
    }
    if (url.endsWith('/preview')) return new Response(new Blob(['test image'], { type: 'image/png' }))
    if (options.method === 'DELETE') {
      removedMedia.push(url.split('/').at(-1))
      return new Response(null, { status: 204 })
    }
    throw new Error(`Unexpected request: ${options.method || 'GET'} ${url}`)
  }
  const server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' })
  let renderer
  try {
    let source = (await server.transformRequest('/src/pages/PostDetail.jsx')).code
    const replace = (from, to) => { source = source.replace(JSON.stringify(from), JSON.stringify(to)) }
    for (const name of ['PostTags', 'PostAttachments']) {
      const path = `/src/components/${name}.jsx`
      globalThis.__detail[name] = await server.ssrLoadModule(path)
      replace(path, moduleUrl(name === 'PostAttachments'
        ? 'export const { PublishedAttachments, AttachmentEditor } = globalThis.__detail.PostAttachments'
        : `export default globalThis.__detail.${name}.default`))
    }
    const bodyEditorPath = '/src/components/PostBodyEditor.jsx'
    globalThis.__detail.PostBodyEditor = await server.ssrLoadModule(bodyEditorPath)
    const lazyBodyEditor = `import(${JSON.stringify(bodyEditorPath)})`
    assert.ok(source.includes(lazyBodyEditor), 'Expected Vite to expose the lazy editor import')
    source = source.replace(lazyBodyEditor, 'Promise.resolve(globalThis.__detail.PostBodyEditor)')
    replace('/src/utils/friendsPress.js', new URL('../src/utils/friendsPress.js', import.meta.url).href)
    replace('/src/utils/postComposition.js', new URL('../src/utils/postComposition.js', import.meta.url).href)
    replace('/src/api/forumMedia.js', new URL('../src/api/forumMedia.js', import.meta.url).href)
    replace('/src/utils/forumFeedReturn.js', new URL('../src/utils/forumFeedReturn.js', import.meta.url).href)
    replace('/src/components/DelayedPlaceholder.js', new URL('../src/components/DelayedPlaceholder.js', import.meta.url).href)
    replace('/node_modules/react/index.js', import.meta.resolve('react'))
    replace('/node_modules/react/jsx-dev-runtime.js', import.meta.resolve('react/jsx-dev-runtime'))
    replace('/node_modules/lucide-react/dist/esm/lucide-react.mjs', import.meta.resolve('lucide-react'))
    replace('/node_modules/react-router-dom/dist/index.mjs', moduleUrl(`import React from ${JSON.stringify(import.meta.resolve('react'))}; export const useParams=()=>({postId:'p1'}); export const useLocation=()=>({pathname:'/forum/p1',search:'',hash:'',state:globalThis.__detail.locationState||null}); export const useNavigate=()=>(path,options)=>{globalThis.__detail.lastOptions=options;globalThis.__detail.navigation.push(path)}; export const useBlocker=()=>({state:'unblocked'}); export const Link=p=>React.createElement('a',{href:p.to,className:p.className},p.children)`))
    replace('/src/components/DraftNavigationDialog.jsx', moduleUrl(`import React from ${JSON.stringify(import.meta.resolve('react'))}; export default function Dialog({blocker}){return blocker.state==='blocked'?React.createElement('div',null,React.createElement('button',{onClick:()=>blocker.reset()},'Keep Editing'),React.createElement('button',{onClick:()=>blocker.proceed()},'Discard Changes')):null}`))
    replace('/src/components/ConfirmationModal.jsx', moduleUrl(`import React from ${JSON.stringify(import.meta.resolve('react'))}; export default p=>React.createElement('div',{'data-confirmation':p.title},p.error,React.createElement('button',{onClick:p.onCancel},p.cancelLabel||'Cancel deletion'),React.createElement('button',{onClick:p.onConfirm,disabled:p.busy},p.confirmLabel))`))
    replace('/src/context/useAuth.js', moduleUrl("export const useAuth=()=>({token:globalThis.__detail.guest?null:'token',user:globalThis.__detail.guest?null:{id:globalThis.__detail.owner?'owner':'other'}})"))
    replace('/src/components/notifications/useNotifications.js', moduleUrl("export const useNotifications=()=>({addNotification:notification=>globalThis.__detail.notification=notification})"))
    replace('/src/context/forumChannelsContext.js', moduleUrl("export const useForumChannels=()=>({channels:[{name:'Valorant',slug:'valorant',aliases:['valorant']}]})"))
    replace('/src/utils/myContentNavigation.js', moduleUrl("export const myContentReturnTo=(_state,fallback)=>fallback"))
    replace('/src/hooks/useInfiniteForumFeed.js', moduleUrl('export const invalidateForumFeedCache=()=>{globalThis.__detail.invalidations=(globalThis.__detail.invalidations||0)+1}'))
    replace('/src/components/PostFollowButton.jsx', moduleUrl(`import React from ${JSON.stringify(import.meta.resolve('react'))}; export default function Follow(){return React.createElement('button',null,'Following')}`))
    replace('/src/components/ReportDialog.jsx', moduleUrl('export default function ReportDialog(){return null}'))
    replace('/src/components/ProfilePreview.jsx', moduleUrl('export default function ProfilePreview() { return null }'))
    replace('/src/components/ForumSelect.jsx', moduleUrl('export default function ForumSelect() { return null }'))
    replace('/src/components/ReplyItem.jsx', moduleUrl(`import React from ${JSON.stringify(import.meta.resolve('react'))}; export default function Reply({reply,replies,onReply,onDelete,replyTarget,renderComposer}){return React.createElement('article',null,reply.content,React.createElement('button',{onClick:()=>onReply(reply)},'Reply to '+reply.author),React.createElement('button',{onClick:()=>onDelete(reply)},'Delete reply '+reply.id),replyTarget?.id===reply.id&&renderComposer(reply),replies.filter(child=>child.parentReplyId===reply.id).map(child=>React.createElement('div',{key:child.id},React.createElement('button',{onClick:()=>onReply(child)},'Reply to '+child.author),replyTarget?.id===child.id&&renderComposer(child))))}`))
    replace('/src/api/forum.js', moduleUrl(`export const getForumPost=async()=>({id:'p1',...globalThis.__detail.fields,title:'A title',game:'Valorant',content:globalThis.__detail.content,author:{id:'owner',displayName:'Author'},likeCount:2}); export const getAllForumComments=async()=>globalThis.__detail.comments; export const getMyForumLike=async()=>{globalThis.__detail.likeReads=(globalThis.__detail.likeReads||0)+1;if(globalThis.__detail.likePending)await globalThis.__detail.likePending;return globalThis.__detail.voteStatus || {liked:true}}; export const getMyCommentLikes=async()=>({ids:[]}); export const setCommentLike=async()=>({likeCount:1}); export const reportForumContent=async()=>({submitted:true}); export const getForumRecommendations=async()=>{globalThis.__detail.recommendationRequests++; return []}; export const likeForumPost=async(_id,_token,reaction)=>({likeCount:reaction === "like" ? 3 : 1,dislikeCount:reaction === "dislike" ? 1 : 0}); export const unlikeForumPost=async()=>({likeCount:1}); export const createForumComment=async(_post,content,_token,parent)=>{globalThis.__detail.calls=(globalThis.__detail.calls||[]).concat([{content,parent}]); if(globalThis.__detail.pending) await globalThis.__detail.pending; return {id:'new',content,author:{id:'owner',username:'Author'}}}; export const updateForumComment=async()=>({}); export const deleteForumComment=async(_post,id)=>{globalThis.__detail.deletedReplies=(globalThis.__detail.deletedReplies||[]).concat(id);if(globalThis.__detail.replyDeleteError)throw new Error(globalThis.__detail.replyDeleteError);return {tombstone:false}}; export const updateForumPost=async(id,body)=>{globalThis.__detail.updates=(globalThis.__detail.updates||[]).concat([{id,body}]); if(globalThis.__detail.updateError) throw new Error(globalThis.__detail.updateError); if(globalThis.__detail.updatePending) await globalThis.__detail.updatePending; const updated={...await getForumPost(),...globalThis.__detail.lastUpdate,id,...body};globalThis.__detail.lastUpdate=updated;return updated}; export const deleteForumPost=async()=>{globalThis.__detail.deletes=(globalThis.__detail.deletes||0)+1;if(globalThis.__detail.deleteError)throw new Error(globalThis.__detail.deleteError);if(globalThis.__detail.deletePending)await globalThis.__detail.deletePending}`))
    source = source.replace(/import ".*?\.css";/g, '')
    const { default: PostDetail } = await import(moduleUrl(source))
    await act(async () => { renderer = TestRenderer.create(React.createElement(PostDetail), rendererOptions); await tick(); await tick() })
    assert.equal(renderer.root.findByType('h1').children[0], 'A title')
    const layoutButton = label => renderer.root.findByProps({ role: 'group', 'aria-label': 'Post layout' })
      .findByProps({ 'aria-label': label })
    const assertLayout = layout => {
      assert.equal(renderer.root.findAllByProps({ 'data-layout': layout }).length, 1)
      assert.equal(layoutButton('Classic').props['aria-pressed'], layout === 'classic')
      assert.equal(layoutButton('Split view').props['aria-pressed'], layout === 'split')
      assert.equal(renderer.root.findAllByProps({ className: 'reply-heading-back' }).length, 0)
    }
    assertLayout('classic')
    const reading = renderer.root.findByProps({ className: 'post-detail-reading' })
    assert.equal(reading.findAllByProps({ className: 'post-detail-header' }).length, 1)
    assert.equal(reading.findAllByProps({ className: 'post-replies' }).length, 1)
    assert.equal(renderer.root.findByProps({ className: 'reply-heading' }).findByType('h2').children[0], 'Replies')
    const replySort = () => renderer.root.findByProps({ label: 'Sort replies' })
    assert.equal(replySort().props.value, 'oldest')
    assert.deepEqual(replySort().props.options.map(option => option.value), ['popular', 'oldest', 'newest'])
    assert.equal(renderer.root.findByProps({ className: 'reply-heading' }).findAllByType('label').length, 0)
    menuNode.open = true
    listeners.get('pointerdown')({ target: 'inside' })
    assert.equal(menuNode.open, true)
    listeners.get('pointerdown')({ target: 'outside' })
    assert.equal(menuNode.open, false)
    menuNode.open = true
    listeners.get('keydown')({ key: 'Escape' })
    assert.equal(menuNode.open, false)
    assert.equal(focused, true)
    const scrollButtons = () => renderer.root.findAllByProps({ 'aria-label': 'Back to top' })
    assert.equal(scrollButtons().length, 0)
    await act(async () => window.scrollTo({ top: 600 }))
    await act(async () => scrollButtons()[0].props.onClick())
    assert.equal(window.scrollY, 0)
    assert.equal(scrollButtons().length, 0)
    assert.deepEqual(backFocus, { preventScroll: true })
    assert.deepEqual(globalThis.__detail.navigation, [])
    assert.equal(renderer.root.findByProps({ className: 'post-detail-box' }).findByType('p').children[0], 'Short post\nSecond line')
    const postImage = renderer.root.findByProps({ className: 'post-detail-box' }).findByType('img')
    assert.ok(postImage.props.src.endsWith('/forum/media/' + originalImage.id))
    assert.equal(renderer.root.findAllByType('a').find(link => link.props.className === 'post-detail-eyebrow').props.href, '/forum/channel/valorant')
    assert.equal(renderer.root.findByProps({ 'aria-label': 'Unlike post' }).props['aria-pressed'], true)
    const reactionButton = label => renderer.root.findByProps({ 'aria-label': label })
    assert.equal(reactionButton('Dislike post').props.disabled, false)
    await act(async () => reactionButton('Dislike post').props.onClick())
    assert.equal(reactionButton('Remove dislike').props['aria-pressed'], true)
    assert.deepEqual(reactionButton('Remove dislike').findByType('span').children, ['1'])
    assert.equal(reactionButton('Like post').props['aria-pressed'], false)
    globalThis.__detail.voteStatus = { disliked: true }
    await act(async () => reactionButton('Remove dislike').props.onClick())
    assert.deepEqual(reactionButton('Dislike post').findByType('span').children, ['0'])
    await act(async () => reactionButton('Like post').props.onClick())
    delete globalThis.__detail.voteStatus
    let resolveLike
    globalThis.__detail.likePending = new Promise(resolve => { resolveLike = resolve })
    const likeReads = globalThis.__detail.likeReads
    const toggleLike = renderer.root.findByProps({ 'aria-label': 'Unlike post' }).props.onClick
    await act(async () => { void toggleLike(); void toggleLike() })
    assert.equal(globalThis.__detail.likeReads, likeReads + 1)
    await act(async () => { resolveLike(); await globalThis.__detail.likePending })
    globalThis.__detail.likePending = null
    const reactionInvalidations = globalThis.__detail.invalidations
    assert.equal(renderer.root.findAllByProps({ className: 'similar-section' }).length, 0)
    assert.equal(renderer.root.findAllByProps({ className: 'post-detail-pagination' }).length, 0)
    assert.equal(renderer.root.findAllByProps({ className: 'post-replies-empty' }).length, 1)
    assert.equal(globalThis.__detail.recommendationRequests, 0)
    const postReply = () => renderer.root.findByProps({ id: 'post-reply' })
    const changeReply = (field, value) => act(async () => field.props.onChange({ target: { value } }))
    assert.equal(reading.findAllByType('textarea').length, 1)
    assert.equal(postReply().props.value, '')
    assert.equal(renderer.root.findAllByProps({ 'aria-label': 'Reply to post' }).length, 0)
    assert.equal(renderer.root.findAllByProps({ className: 'reply-target-row' }).length, 0)
    assert.ok(postReply().props.placeholder)
    assert.ok(reading.findAllByType('label').some(label => label.props.htmlFor === 'post-reply'))
    assert.equal(renderer.root.findAllByProps({ id: 'reply-keyboard-hint' }).length, 0)
    const key = (overrides = {}) => { let prevented = false; const event = { key:'Enter', preventDefault:() => { prevented = true }, ...overrides }; renderer.root.findByProps({ id: 'post-reply' }).props.onKeyDown(event); return prevented }
    await act(async () => { assert.equal(key(), true) })
    assert.equal(globalThis.__detail.calls, undefined)
    await act(async () => renderer.root.findByProps({ id: 'post-reply' }).props.onChange({ target: { value: '你好' } }))
    await act(async () => { assert.equal(key({shiftKey:true}), false); assert.equal(key({nativeEvent:{isComposing:true}}), false); assert.equal(key({keyCode:229}), false) })
    await act(async () => { renderer.root.findByProps({ id: 'post-reply' }).props.onCompositionStart(); assert.equal(key(), false); renderer.root.findByProps({ id: 'post-reply' }).props.onCompositionEnd() })
    let resolveReply
    globalThis.__detail.pending = new Promise(resolve => { resolveReply = resolve })
    await act(async () => { assert.equal(key(), true); assert.equal(key(), true) })
    assert.deepEqual(globalThis.__detail.calls, [{content:'你好',parent:undefined}])
    await act(async () => { resolveReply(); await tick() })
    globalThis.__detail.pending = null
    assert.equal(globalThis.__detail.notification.type, 'success')
    assert.equal(postReply().props.value, '')
    assert.equal(renderer.root.findAllByType('button').some(button => button.children.some(child => typeof child === 'string' && child.trim() === 'Edit')), true)
    const edit = () => renderer.root.findAllByType('button').find(button => button.children.some(child => typeof child === 'string' && child.trim() === 'Edit'))
    await act(async () => edit().props.onClick())
    assert.equal(renderer.root.findByProps({ 'aria-label': 'Post title' }).props.value, 'A title')
    const bodyEditor = () => renderer.root.findByType(globalThis.__detail.PostBodyEditor.default)
    const richMode = bodyEditor().findAllByType('button').find(button => button.children.includes('Rich text'))
    assert.ok(richMode, 'Expected the rich text editor mode')
    assert.equal(richMode.props['aria-pressed'], true)
    assert.equal(bodyEditor().props.value, 'Short post\nSecond line')
    assert.equal(renderer.root.findAllByProps({ id: 'edit-post-game' }).length, 0)
    assert.equal(renderer.root.findByProps({ 'aria-label': 'Attached link' }).props.value, originalLink)
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Remove image 1' }).props.onClick())
    await act(async () => renderer.root.findByProps({ className: 'post-attachment-editor' }).findByProps({ type: 'file' }).props.onChange({
      target: { files: [new File(['image'], 'replacement.png', { type: 'image/png' })], value: '' },
    }))
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Remove tag Guide' }).props.onClick())
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Remove link' }).props.onClick())
    await act(async () => renderer.root.findByProps({ className: 'post-edit-actions' }).findAllByType('button')[0].props.onClick())
    assert.equal(renderer.root.findByProps({ 'aria-label': 'Post title' }).props.value, 'A title')
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Keep Editing')).props.onClick())
    assert.equal(renderer.root.findAllByProps({ 'aria-label': 'Attached link' }).length, 0)
    await act(async () => renderer.root.findByProps({ className: 'post-edit-actions' }).findAllByType('button')[0].props.onClick())
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Discard Changes')).props.onClick())
    assert.equal(renderer.root.findByType('h1').children[0], 'A title')
    assert.equal(renderer.root.findByProps({ className: 'post-attached-link' }).props.href, originalLink)
    assert.deepEqual(removedMedia, [uploadedImage.id])
    assert.ok(renderer.root.findByProps({ 'aria-label': 'Enlarge image 1' }).findByType('img').props.src.endsWith(originalImage.id))
    assert.equal(globalThis.__detail.updates, undefined)
    await act(async () => edit().props.onClick())
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Post title' }).props.onChange({ target: { value: 'Updated title' } }))
    globalThis.__detail.updateError = 'Not authorized'
    await act(async () => { await renderer.root.findByProps({ id: 'post-edit-form' }).props.onSubmit({ preventDefault() {} }) })
    assert.equal(renderer.root.findByProps({ 'aria-label': 'Post title' }).props.value, 'Updated title')
    assert.match(renderer.root.findByProps({ className: 'post-detail-feedback' }).children[0], /Not authorized/)
    delete globalThis.__detail.updateError
    let resolveUpdate
    globalThis.__detail.updatePending = new Promise(resolve => { resolveUpdate = resolve })
    const submitEdit = renderer.root.findByProps({ id: 'post-edit-form' }).props.onSubmit
    await act(async () => { void submitEdit({ preventDefault() {} }); void submitEdit({ preventDefault() {} }) })
    assert.equal(globalThis.__detail.updates.length, 2)
    assert.deepEqual(globalThis.__detail.updates.at(-1), { id: 'p1', body: { title: 'Updated title' } })
    await act(async () => { resolveUpdate(); await tick() })
    assert.equal(renderer.root.findByType('h1').children[0], 'Updated title')
    assert.equal(globalThis.__detail.invalidations, reactionInvalidations + 1)
    await act(async () => edit().props.onClick())
    const submitPost = () => act(async () => renderer.root.findByProps({ id: 'post-edit-form' }).props.onSubmit({ preventDefault() {} }))
    const changeLink = value => act(async () => renderer.root.findByProps({ 'aria-label': 'Attached link' }).props.onChange({ target: { value } }))
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Remove tag Guide' }).props.onClick())
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Remove image 1' }).props.onClick())
    await act(async () => bodyEditor().props.onChange('', 'markdown'))
    await changeLink('file:///invalid')
    await submitPost()
    assert.equal(globalThis.__detail.updates.length, 2)
    const newLink = 'https://example.com/updated'
    await changeLink(newLink)
    await submitPost()
    assert.deepEqual(globalThis.__detail.updates.at(-1).body, { content: '', contentFormat: 'markdown', tags: [], media: [], linkUrl: newLink })
    assert.equal(renderer.root.findByProps({ className: 'post-attached-link' }).props.href, newLink)
    assert.equal(renderer.root.findAllByProps({ 'aria-label': 'Enlarge image 1' }).length, 0)
    assert.deepEqual(removedMedia, [uploadedImage.id])
    await t.test('an image inserted between paragraphs previews, survives removal and restoration, and saves once', async () => {
      const id = '522a2c59-e94b-4bd5-bc62-dcd840e0c7a9'
      globalThis.__detail.uploadedImage = { id, kind: 'image' }
      const text = 'First paragraph.\n\nLast paragraph.'
      const imageText = 'First paragraph.\n\n![Map overview](/forum/media/' + id + ')\n\nLast paragraph.'
      const imageMedia = [{ id, kind: 'image', placement: 'body' }]
      await act(async () => edit().props.onClick())
      const chooseMode = label => act(async () => renderer.root.findAllByType('button')
        .find(button => button.children.some(child => typeof child === 'string' && child.trim() === label)).props.onClick())
      await chooseMode('Markdown')
      const changeText = value => act(async () => renderer.root.findByProps({ id: 'post-content' }).props.onChange({ target: { value } }))
      await changeText(text)
      bodyInput.selectionEnd = text.indexOf('\n')
      await act(async () => renderer.root.findByProps({ 'aria-label': 'Body image file' }).props.onChange({
        target: { files: [new File(['image'], 'Map-overview.png', { type: 'image/png' })], value: '' },
      }))
      assert.equal(bodyEditor().props.value, imageText)
      assert.deepEqual(bodyEditor().props.media, imageMedia)
      assert.equal(renderer.root.findByProps({ className: 'post-attachment-editor' }).findAllByType('img').length, 0)
      await chooseMode('Preview')
      const preview = renderer.root.findByProps({ 'aria-label': 'Post preview' })
      assert.match(preview.findByType('img').props.src, /^blob:/)
      await chooseMode('Markdown')
      await changeText(text)
      assert.deepEqual(bodyEditor().props.media, [])
      await changeText(imageText)
      assert.deepEqual(bodyEditor().props.media, imageMedia)
      await submitPost()
      assert.deepEqual(globalThis.__detail.updates.at(-1).body, { content: imageText, media: imageMedia })
      assert.deepEqual(removedMedia, [uploadedImage.id])
      const images = renderer.root.findByProps({ className: 'post-detail-box' }).findAllByType('img')
      assert.equal(images.length, 1)
      assert.ok(images[0].props.src.endsWith('/forum/media/' + id))
      delete globalThis.__detail.uploadedImage
    })
    const deletePost = () => renderer.root.findAllByType('button').find(button => button.children.some(child => typeof child === 'string' && child.trim() === 'Delete'))
    await act(async () => deletePost().props.onClick())
    assert.equal(renderer.root.findByProps({ 'data-confirmation': 'Delete this post?' }).type, 'div')
    assert.equal(globalThis.__detail.deletes, undefined)
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Cancel deletion')).props.onClick())
    assert.equal(globalThis.__detail.deletes, undefined)
    await act(async () => deletePost().props.onClick())
    globalThis.__detail.deleteError = 'Forbidden'
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Delete Post')).props.onClick())
    assert.match(renderer.root.findByProps({ 'data-confirmation': 'Delete this post?' }).children[0], /Forbidden/)
    delete globalThis.__detail.deleteError
    let resolveDelete
    globalThis.__detail.deletePending = new Promise(resolve => { resolveDelete = resolve })
    const confirm = renderer.root.findAllByType('button').find(button => button.children.includes('Delete Post')).props.onClick
    await act(async () => { void confirm(); void confirm() })
    assert.equal(globalThis.__detail.deletes, 2)
    await act(async () => { resolveDelete(); await globalThis.__detail.deletePending; await tick() })
    assert.equal(renderer.root.findAllByProps({ 'data-confirmation': 'Delete this post?' }).length, 0)
    assert.equal(globalThis.__detail.invalidations, reactionInvalidations + 4)
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Back to Forum' }).props.onClick())
    assert.equal(globalThis.__detail.navigation.at(-1), '/forum')
    await act(async () => renderer.unmount())
    globalThis.__detail.owner = false
    globalThis.__detail.locationState = {fromForum:'/forum/channel/valorant?sort=new'}
    globalThis.__detail.content = 'Long content '.repeat(1000)
    globalThis.__detail.comments = [
      { id: 'c1', content: 'A reply', author: { id: 'a', username: 'Reader' }, createdAt: '2026-01-01T12:00:00Z', likeCount: 2 },
      { id: 'c2', content: 'Another reply', author: { id: 'b', username: 'Other' }, createdAt: '2026-01-02T12:00:00Z', likeCount: 6 },
      { id: 'c3', parentReplyId: 'c1', content: 'Nested', author: { id: 'c', username: 'Nested Reader' } },
      { id: 'c4', content: 'Latest reply', author: { id: 'd', username: 'Player' }, createdAt: '2026-01-03T12:00:00Z', likeCount: 0 },
    ]
    await act(async () => { renderer = TestRenderer.create(React.createElement(PostDetail), rendererOptions); await tick(); await tick() })
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Back to Forum' }).props.onClick())
    assert.equal(globalThis.__detail.navigation.at(-1), '/forum/channel/valorant?sort=new')
    assert.equal(renderer.root.findByProps({ className: 'post-detail-box' }).findByType('p').children[0], globalThis.__detail.content)
    assert.equal(renderer.root.findAllByProps({ className: 'post-replies-empty' }).length, 0)
    const rootReplyTexts = () => renderer.root.findByProps({ className: 'reply-list' }).findAllByType('article').map(article => article.children[0])
    assert.deepEqual(rootReplyTexts(), ['A reply', 'Another reply', 'Latest reply'])
    await act(async () => replySort().props.onValueChange('popular'))
    assert.deepEqual(rootReplyTexts(), ['Another reply', 'A reply', 'Latest reply'])
    await act(async () => replySort().props.onValueChange('newest'))
    assert.deepEqual(rootReplyTexts(), ['Latest reply', 'Another reply', 'A reply'])
    const firstReply = renderer.root.findAllByType('article').find(article => article.children.includes('A reply'))
    delete globalThis.__detail.notification
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Unlike post' }).props.onClick())
    assert.equal(globalThis.__detail.notification, undefined)
    assert.equal(renderer.root.findAllByType('article').find(article => article.children.includes('A reply')), firstReply)
    const threadReply = () => firstReply.findByType('textarea')
    await changeReply(postReply(), 'My top-level draft')
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Reply to Reader')).props.onClick())
    assert.equal(threadReply().props.value, '')
    assert.notEqual(threadReply().props.id, postReply().props.id)
    await changeReply(threadReply(), 'Reply text')
    await t.test('switching post layouts preserves open replies, drafts and sorting', async () => {
      const initialThread = threadReply()
      const initialPostReply = postReply()
      const initialOrder = rootReplyTexts()
      const initialLocation = [...globalThis.__detail.navigation]
      for (const [label, layout] of [['Split view', 'split'], ['Classic', 'classic'], ['Split view', 'split']]) {
        await act(async () => layoutButton(label).props.onClick())
        assertLayout(layout)
        assert.equal(threadReply(), initialThread)
        assert.equal(postReply(), initialPostReply)
        assert.equal(threadReply().props.value, 'Reply text')
        assert.equal(postReply().props.value, 'My top-level draft')
        assert.equal(replySort().props.value, 'newest')
        assert.deepEqual(rootReplyTexts(), initialOrder)
        assert.deepEqual(globalThis.__detail.navigation, initialLocation)
      }
    })
    await act(async () => discussion.scrollTo({ top: 480 }))
    assert.equal(scrollButtons().length, 1)
    assert.equal(story.scrollTop, 0)
    await act(async () => story.scrollTo({ top: 300 }))
    await act(async () => scrollButtons()[0].props.onClick())
    assert.equal(discussion.scrollTop, 0)
    assert.equal(story.scrollTop, 0)
    assert.equal(scrollButtons().length, 0)
    await act(async () => threadReply().props.onKeyDown({key:'Enter',preventDefault(){}}))
    assert.equal(globalThis.__detail.calls.at(-1).parent, 'c1')
    assert.equal(postReply().props.value, 'My top-level draft')
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Reply to Nested Reader')).props.onClick())
    await changeReply(threadReply(), 'Nested reply')
    await act(async () => threadReply().props.onKeyDown({key:'Enter',preventDefault(){}}))
    assert.equal(globalThis.__detail.calls.at(-1).parent, 'c3')
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Reply to Reader')).props.onClick())
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Reply to Reader')).props.onClick())
    assert.equal(renderer.root.findAllByType('textarea').length, 1)
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Reply to Reader')).props.onClick())
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Reply to Other')).props.onClick())
    const otherThread = renderer.root.findAllByType('article').find(article => article.children.includes('Another reply'))
    assert.equal(otherThread.findAllByType('textarea').length, 1)
    assert.equal(renderer.root.findAllByType('textarea').length, 2)
    await act(async () => otherThread.findAllByType('button').find(button => button.children.includes('Cancel')).props.onClick())
    assert.equal(renderer.root.findAllByType('textarea').length, 1)
    assert.equal(postReply().props.value, 'My top-level draft')
    assert.equal(renderer.root.findAllByType('button').some(button => button.children.some(child => typeof child === 'string' && child.trim() === 'Edit')), false)
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Delete reply c1')).props.onClick())
    assert.equal(globalThis.__detail.deletedReplies, undefined)
    globalThis.__detail.replyDeleteError = 'Delete replies before deleting this comment'
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Delete Reply')).props.onClick())
    assert.match(renderer.root.findByProps({ 'data-confirmation': 'Delete this reply?' }).children[0], /Delete replies before/)
    assert.equal(renderer.root.findAllByType('article').some(article => article.children.includes('A reply')), true)
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Cancel deletion')).props.onClick())
    delete globalThis.__detail.replyDeleteError
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Delete reply c2')).props.onClick())
    await act(async () => renderer.root.findAllByType('button').find(button => button.children.includes('Delete Reply')).props.onClick())
    assert.deepEqual(globalThis.__detail.deletedReplies, ['c1', 'c2'])
    assert.equal(renderer.root.findAllByType('article').some(article => article.children.includes('Another reply')), false)
    assert.equal(renderer.root.findAllByType('article').some(article => article.children.includes('A reply')), true)
    assert.equal(renderer.root.findAllByType('a').filter(link => link.props.className === 'similar-post-button').length, 0)
    assert.equal(renderer.root.findAllByProps({ className: 'post-detail-pagination' }).length, 0)
    assert.equal(globalThis.__detail.recommendationRequests, 0)
    assert.doesNotMatch(JSON.stringify(renderer.toJSON()), /Similar Recommendations|Another post/)
    await act(async () => renderer.unmount())
    renderer = null
    globalThis.__detail.guest = true
    const mountDetail = () => act(async () => {
      renderer = TestRenderer.create(React.createElement(PostDetail), rendererOptions)
      await tick()
    })
    const clickLabel = label => act(async () => renderer.root.findByProps({ 'aria-label': label }).props.onClick())
    const clickText = text => act(async () => renderer.root.findAllByType('button').find(button => button.children.includes(text)).props.onClick())
    await mountDetail()
    await t.test('a new detail view restores the selected layout in this tab', async () => {
      assertLayout('split')
      await act(async () => layoutButton('Classic').props.onClick())
      assertLayout('classic')
    })
    assert.equal(postReply().props.value, '')
    for (const action of ['Like post', 'Dislike post']) {
      await clickLabel(action)
      assert.equal(renderer.root.findAllByType('textarea').length, 1)
      await clickText('Continue reading')
      assert.equal(renderer.root.findAllByProps({ confirmLabel: 'Sign In' }).length, 0)
    }
    const guestDraft = 'Guest question about the game'
    await changeReply(postReply(), guestDraft)
    const countBeforeGuestSubmit = globalThis.__detail.calls.length
    const submitGuestReply = () => act(async () => renderer.root.findByType('form').props.onSubmit({ preventDefault() {} }))
    await submitGuestReply()
    assert.equal(renderer.root.findAllByProps({ 'data-confirmation': 'Sign in to reply' }).length, 1)
    assert.equal(globalThis.__detail.calls.length, countBeforeGuestSubmit)
    await clickText('Continue reading')
    assert.equal(postReply().props.value, guestDraft)
    await submitGuestReply()
    await clickText('Sign In')
    const rootDestination = globalThis.__detail.lastOptions.state.from
    assert.equal(rootDestination.pathname, '/forum/p1')
    assert.equal(rootDestination.state.resumePostReply.rootDraft, guestDraft)
    await act(async () => renderer.unmount())
    globalThis.__detail.guest = false
    globalThis.__detail.locationState = rootDestination.state
    await mountDetail()
    assert.equal(renderer.root.findAllByType('textarea').length, 1)
    assert.equal(postReply().props.value, guestDraft)
    assert.equal(globalThis.__detail.calls.length, countBeforeGuestSubmit)
    await act(async () => renderer.unmount())
    globalThis.__detail.guest = true
    globalThis.__detail.locationState = { fromForum: rootDestination.state.fromForum }
    await mountDetail()
    await changeReply(postReply(), guestDraft)
    await clickText('Reply to Nested Reader')
    await clickText('Sign In')
    const destination = globalThis.__detail.lastOptions.state.from
    assert.equal(globalThis.__detail.navigation.at(-1), '/signin')
    assert.equal(destination.pathname, '/forum/p1')
    assert.equal(destination.state.resumePostReply.postId, 'p1')
    assert.equal(destination.state.resumePostReply.replyId, 'c3')
    await act(async () => renderer.unmount())
    globalThis.__detail.guest = false
    globalThis.__detail.locationState = destination.state
    Object.defineProperty(globalThis.window, 'sessionStorage', {
      get() { throw new DOMException('Storage is disabled', 'SecurityError') },
    })
    await mountDetail()
    await t.test('layout switching works when tab storage is unavailable', async () => {
      assertLayout('classic')
      await act(async () => layoutButton('Split view').props.onClick())
      assertLayout('split')
    })
    assert.equal(renderer.root.findAllByType('textarea').length, 2)
    assert.equal(postReply().props.value, guestDraft)
    assert.equal(globalThis.__detail.lastOptions.state.resumePostReply, undefined)
    assert.equal(globalThis.__detail.lastOptions.state.fromForum, destination.state.fromForum)
    const resumedThread = renderer.root.findAllByType('article').find(article => article.children.includes('A reply'))
    assert.equal(resumedThread.findAllByType('textarea').length, 1)
    assert.notEqual(resumedThread.findByType('textarea').props.id, postReply().props.id)

  } finally {
    if (renderer) await act(async () => renderer.unmount())
    globalThis.IS_REACT_ACT_ENVIRONMENT = oldAct
    globalThis.document = oldDocument
    globalThis.window = oldWindow
    globalThis.fetch = oldFetch
    delete globalThis.__detail
    await server.close()
  }
})

test('post body uses natural height and actions sit beneath it', async () => {
  const css = await readFile(new URL('../src/pages/PostDetail.css', import.meta.url), 'utf8')
  assert.match(css, /\.post-content-row\s*\{\s*display:\s*block/)
  const body = css.match(/\.post-detail-box\s*\{([^}]*)\}/)[1]
  assert.doesNotMatch(body, /(?:min-)?height\s*:/)
  assert.match(css, /\.post-detail-header\s*\{[^}]*display:\s*flex[^}]*justify-content:\s*space-between/)
  assert.match(css, /\.post-content-row\s*>\s*\.post-detail-actions\s*\{[^}]*gap:/)
  assert.doesNotMatch(css.match(/\.reply-list\s*\{([^}]*)\}/)?.[1] || '', /overflow|max-height|height\s*:/)
  assert.match(css, /\.reply-heading\s*\{[^}]*position:\s*sticky;[^}]*top:\s*var\(--connection-sidebar-top/)
  assert.match(css, /background-image:\s*var\(--app-page-background\)/)
  assert.match(css, /\.post-scroll-top\s*\{[^}]*position:\s*fixed/)
  const appCss = await readFile(new URL('../src/App.css', import.meta.url), 'utf8')
  assert.match(appCss, /\.app-shell\s*\{[^}]*overflow:\s*clip/)
})
