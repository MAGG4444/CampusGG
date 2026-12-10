import test from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { createServer } from 'vite'
import { readFile } from 'node:fs/promises'

const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
const tick = () => new Promise(resolve => setTimeout(resolve, 0))

test('post detail renders compact discussion, permissions and navigation', async () => {
  const oldAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  const oldObserver = globalThis.IntersectionObserver
  const oldDocument = globalThis.document
  const oldWindow = globalThis.window
  const oldFetch = globalThis.fetch
  globalThis.window = { addEventListener() {}, removeEventListener() {} }
  const listeners = new Map()
  globalThis.document = { documentElement: { style: {} }, addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) }
  let focused = false
  const menuNode = { open: false, contains: target => target === 'inside', querySelector: () => ({ focus: () => { focused = true } }) }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  let notifyBackVisibility
  let disconnected = 0
  globalThis.IntersectionObserver = class {
    constructor(callback) { notifyBackVisibility = callback }
    observe() {}
    disconnect() { disconnected += 1 }
  }
  const rendererOptions = { createNodeMock: element => element.props.className === 'post-back-button' ? {} : element.props.className === 'post-more-menu' ? menuNode : null }
  globalThis.__detail = { owner: true, comments: [], recommendationRequests: 0, content: 'Short post\nSecond line', navigation: [] }
  const originalImage = { id: 'original-image', kind: 'image' }
  const uploadedImage = { id: 'new-image', kind: 'image' }
  const originalLink = 'https://example.com/old'
  globalThis.__detail.fields = { tags: ['Guide'], linkUrl: originalLink, media: [originalImage], hasImage: true }
  const removedMedia = []
  globalThis.fetch = async (url, options = {}) => {
    if (url.endsWith('/forum/media') && options.method === 'POST') {
      assert.equal(options.body.get('file').type, 'image/png')
      return Response.json(uploadedImage)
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
    for (const name of ['PostBody', 'PostBodyEditor', 'PostTags', 'PostAttachments']) {
      const path = `/src/components/${name}.jsx`
      globalThis.__detail[name] = await server.ssrLoadModule(path)
      replace(path, moduleUrl(name === 'PostAttachments'
        ? 'export const { PublishedAttachments, AttachmentEditor } = globalThis.__detail.PostAttachments'
        : `export default globalThis.__detail.${name}.default`))
    }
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
    replace('/src/components/ReplyItem.jsx', moduleUrl(`import React from ${JSON.stringify(import.meta.resolve('react'))}; export default function Reply({reply,replies,onReply,onDelete,replyTarget,renderComposer}){return React.createElement('article',null,reply.content,React.createElement('button',{onClick:()=>onReply(reply)},'Reply to '+reply.author),React.createElement('button',{onClick:()=>onDelete(reply)},'Delete reply '+reply.id),replyTarget?.id===reply.id&&renderComposer(reply),replies.filter(child=>child.parentReplyId===reply.id).map(child=>React.createElement('div',{key:child.id},React.createElement('button',{onClick:()=>onReply(child)},'Reply to '+child.author),replyTarget?.id===child.id&&renderComposer(child))))}`))
    replace('/src/api/forum.js', moduleUrl(`export const getForumPost=async()=>({id:'p1',...globalThis.__detail.fields,title:'A title',game:'Valorant',content:globalThis.__detail.content,author:{id:'owner',displayName:'Author'},likeCount:2}); export const getAllForumComments=async()=>globalThis.__detail.comments; export const getMyForumLike=async()=>{globalThis.__detail.likeReads=(globalThis.__detail.likeReads||0)+1;if(globalThis.__detail.likePending)await globalThis.__detail.likePending;return globalThis.__detail.voteStatus || {liked:true}}; export const getMyCommentLikes=async()=>({ids:[]}); export const setCommentLike=async()=>({likeCount:1}); export const reportForumContent=async()=>({submitted:true}); export const getForumRecommendations=async()=>{globalThis.__detail.recommendationRequests++; return []}; export const likeForumPost=async(_id,_token,reaction)=>({likeCount:reaction === "like" ? 3 : 1,dislikeCount:reaction === "dislike" ? 1 : 0}); export const unlikeForumPost=async()=>({likeCount:1}); export const createForumComment=async(_post,content,_token,parent)=>{globalThis.__detail.calls=(globalThis.__detail.calls||[]).concat([{content,parent}]); if(globalThis.__detail.pending) await globalThis.__detail.pending; return {id:'new',content,author:{id:'owner',username:'Author'}}}; export const updateForumComment=async()=>({}); export const deleteForumComment=async(_post,id)=>{globalThis.__detail.deletedReplies=(globalThis.__detail.deletedReplies||[]).concat(id);if(globalThis.__detail.replyDeleteError)throw new Error(globalThis.__detail.replyDeleteError);return {tombstone:false}}; export const updateForumPost=async(id,body)=>{globalThis.__detail.updates=(globalThis.__detail.updates||[]).concat([{id,body}]); if(globalThis.__detail.updateError) throw new Error(globalThis.__detail.updateError); if(globalThis.__detail.updatePending) await globalThis.__detail.updatePending; return {...await getForumPost(),id,...body}}; export const deleteForumPost=async()=>{globalThis.__detail.deletes=(globalThis.__detail.deletes||0)+1;if(globalThis.__detail.deleteError)throw new Error(globalThis.__detail.deleteError);if(globalThis.__detail.deletePending)await globalThis.__detail.deletePending}`))
    source = source.replace(/import ".*?\.css";/g, '')
    const { default: PostDetail } = await import(moduleUrl(source))
    await act(async () => { renderer = TestRenderer.create(React.createElement(PostDetail), rendererOptions); await tick(); await tick() })
    assert.equal(renderer.root.findByType('h1').children[0], 'A title')
    const reading = renderer.root.findByProps({ className: 'post-detail-reading' })
    assert.equal(reading.findAllByProps({ className: 'post-detail-header' }).length, 1)
    assert.equal(reading.findAllByProps({ className: 'post-replies' }).length, 1)
    assert.equal(renderer.root.findByProps({ className: 'reply-heading' }).findByType('h2').children[0], 'Replies')
    assert.equal(renderer.root.findByProps({ 'aria-label': 'Sort replies' }).type, 'select')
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
    const stickyBack = () => renderer.root.findByProps({ 'aria-label': 'Back to Forum from replies' })
    assert.equal(stickyBack().props['aria-hidden'], true)
    assert.equal(stickyBack().props.tabIndex, -1)
    await act(async () => notifyBackVisibility([{ isIntersecting: false, boundingClientRect: { bottom: 900 } }]))
    assert.equal(stickyBack().props['aria-hidden'], true)
    await act(async () => notifyBackVisibility([{ isIntersecting: true, boundingClientRect: { bottom: 100 } }]))
    assert.equal(stickyBack().props['aria-hidden'], true)
    await act(async () => notifyBackVisibility([{ isIntersecting: false, boundingClientRect: { bottom: -1 } }]))
    assert.equal(stickyBack().props['aria-hidden'], false)
    assert.equal(stickyBack().props.tabIndex, 0)
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Back to Forum from replies' }).props.onClick())
    assert.equal(globalThis.__detail.navigation.at(-1), '/forum')
    await act(async () => notifyBackVisibility([{ isIntersecting: true, boundingClientRect: { bottom: 100 } }]))
    assert.equal(stickyBack().props['aria-hidden'], true)
    await act(async () => renderer.root.findByType('select').props.onChange({target:{value:'popular'}}))
    assert.equal(renderer.root.findByType('select').props.value, 'popular')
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
    assert.equal(renderer.root.findAllByType('button').find(button => button.children.includes('Rich text')).props['aria-pressed'], true)
    const bodyEditor = () => renderer.root.findByType(globalThis.__detail.PostBodyEditor.default)
    assert.equal(bodyEditor().props.value, 'Short post\nSecond line')
    assert.equal(renderer.root.findAllByProps({ id: 'edit-post-game' }).length, 0)
    assert.equal(renderer.root.findByProps({ 'aria-label': 'Attached link' }).props.value, originalLink)
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Remove image 1' }).props.onClick())
    await act(async () => renderer.root.findByProps({ type: 'file' }).props.onChange({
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
    assert.equal(globalThis.__detail.invalidations, reactionInvalidations + 3)
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Back to Forum' }).props.onClick())
    assert.equal(globalThis.__detail.navigation.at(-1), '/forum')
    await act(async () => renderer.unmount())
    assert.equal(disconnected, 1)
    globalThis.__detail.owner = false
    globalThis.__detail.locationState = {fromForum:'/forum/channel/valorant?sort=new'}
    globalThis.__detail.content = 'Long content '.repeat(1000)
    globalThis.__detail.comments = [{ id:'c1', content:'A reply', author:{ id:'a', username:'Reader' } }, { id:'c2', content:'Another reply', author:{ id:'b', username:'Other' } }, { id:'c3', parentReplyId:'c1', content:'Nested', author:{ id:'c', username:'Nested Reader' } }]
    await act(async () => { renderer = TestRenderer.create(React.createElement(PostDetail), rendererOptions); await tick(); await tick() })
    await act(async () => notifyBackVisibility([{ isIntersecting: false, boundingClientRect: { bottom: -1 } }]))
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Back to Forum from replies' }).props.onClick())
    assert.equal(globalThis.__detail.navigation.at(-1), '/forum/channel/valorant?sort=new')
    assert.equal(renderer.root.findByProps({ className: 'post-detail-box' }).findByType('p').children[0], globalThis.__detail.content)
    assert.equal(renderer.root.findAllByProps({ className: 'post-replies-empty' }).length, 0)
    assert.equal(renderer.root.findAllByType('article').some(article => article.children.includes('A reply')), true)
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
    assert.equal(disconnected, 2)
    globalThis.__detail.guest = true
    const mountDetail = () => act(async () => {
      renderer = TestRenderer.create(React.createElement(PostDetail), rendererOptions)
      await tick()
    })
    const clickLabel = label => act(async () => renderer.root.findByProps({ 'aria-label': label }).props.onClick())
    const clickText = text => act(async () => renderer.root.findAllByType('button').find(button => button.children.includes(text)).props.onClick())
    await mountDetail()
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
    await mountDetail()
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
    globalThis.IntersectionObserver = oldObserver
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
  assert.match(css, /\.reply-heading-back\s*\{[^}]*position:\s*absolute/)
  assert.match(css, /\.reply-heading-back\[aria-hidden='true'\]\s*\{[^}]*visibility:\s*hidden/)
  const appCss = await readFile(new URL('../src/App.css', import.meta.url), 'utf8')
  assert.match(appCss, /\.app-shell\s*\{[^}]*overflow:\s*clip/)
})
