import DelayedPlaceholder from '../components/DelayedPlaceholder.js'
import { cachedFeedPost } from '../utils/forumFeedReturn.js'
import { friendsPress } from '../utils/friendsPress.js'
import { myContentReturnTo } from '../utils/myContentNavigation.js'

import { lazy, Suspense, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'

import {
  ArrowLeft,
  ArrowUp,
  ClockArrowUp,
  Columns2,
  Flag,
  History,
  MoreHorizontal,
  Pencil,
  Rows2,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  TrendingUp,
} from 'lucide-react'

import { Link, useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { useForumChannels } from '../context/forumChannelsContext.js'
import { useNotifications } from '../components/notifications/useNotifications.js'

import ReplyItem from '../components/ReplyItem.jsx'
import ForumSelect from '../components/ForumSelect.jsx'
import ProfilePreview from '../components/ProfilePreview.jsx'
import PostTags from '../components/PostTags.jsx'
import { AttachmentEditor, PublishedAttachments } from '../components/PostAttachments.jsx'
import { postEditFields, changedPostFields, mediaWithBodyImages, validatePostFields } from '../utils/postComposition.js'
import { removePostMedia } from '../api/forumMedia.js'
import ReportDialog from '../components/ReportDialog.jsx'
import PostFollowButton from '../components/PostFollowButton.jsx'
import DraftNavigationDialog from '../components/DraftNavigationDialog.jsx'
import ConfirmationModal from '../components/ConfirmationModal.jsx'
import { invalidateForumFeedCache } from '../hooks/useInfiniteForumFeed.js'

import {
  getForumPost,
  getAllForumComments,
  getMyForumLike,
  likeForumPost,
  unlikeForumPost,
  createForumComment,
  updateForumComment,
  deleteForumComment,
  getMyCommentLikes,
  setCommentLike,
  reportForumContent,
  updateForumPost,
  deleteForumPost,
} from '../api/forum.js'

import './Lobby.css'
import './PostDetail.css'
import './PostDetailPreview.css'

const PostBodyEditor = lazy(() => import('../components/PostBodyEditor.jsx'))

const postLayoutKey = 'campusgg:post-detail-layout'
const postLayouts = [
  { value: 'classic', label: 'Classic', icon: Rows2 },
  { value: 'split', label: 'Split view', icon: Columns2 },
]

function readPostLayout() {
  try {
    return window.sessionStorage.getItem(postLayoutKey) === 'split' ? 'split' : 'classic'
  } catch {
    return 'classic'
  }
}

const replySortOptions = [
  { value: 'popular', label: 'Popular', icon: <TrendingUp size={16} aria-hidden="true" /> },
  { value: 'oldest', label: 'Oldest First', icon: <History size={16} aria-hidden="true" /> },
  { value: 'newest', label: 'Newest First', icon: <ClockArrowUp size={16} aria-hidden="true" /> },
]

function normalizeComment(comment) {
  return {
    ...comment,
    parentReplyId: comment.parentReplyId ?? null,
    authorId: comment.author?.id,
    authorPictureVersion: comment.author?.profilePictureVersion,
    author:
      comment.deletedAt ? 'Deleted reply' : comment.author?.displayName ||
      comment.author?.username ||
      'Unknown User',
    time: comment.createdAt
      ? new Date(comment.createdAt).toLocaleString()
      : '',
  }
}

// The route and authenticated user identify the data on this page.
// Using a key resets its state when either changes, without calling
// synchronous setState setters at the top of an effect.
function discardEditUploads(ids, token) {
  for (const id of ids) void removePostMedia(id, token).catch(() => {})
  ids.clear()
}

function releaseEditImageUrls(urls) {
  for (const url of urls) URL.revokeObjectURL(url)
  urls.clear()
}

function PostScrollTop({ storyRef, discussionRef, backButtonRef, layout }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const panes = [storyRef.current, discussionRef.current].filter(Boolean)
    const update = () => setVisible(window.scrollY > 160 || panes.some(pane => pane.scrollTop > 160))
    const targets = [window, ...panes]
    for (const target of targets) target.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    update()
    return () => {
      for (const target of targets) target.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [storyRef, discussionRef, layout])

  function returnToTop() {
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    for (const pane of [storyRef.current, discussionRef.current]) {
      if (pane?.scrollTop) pane.scrollTo({ top: 0, behavior })
    }
    if (window.scrollY) window.scrollTo({ top: 0, behavior })
    backButtonRef.current?.focus({ preventScroll: true })
  }

  return visible && (
    <button className="post-scroll-top" type="button" aria-label="Back to top" title="Back to top" onClick={returnToTop}>
      <ArrowUp size={20} aria-hidden="true" />
    </button>
  )
}

function PostDetail() {
  const { postId } = useParams()
  const { token, user } = useAuth()

  return (
    <PostDetailContent
      key={`${postId ?? ''}:${token ?? ''}`}
      postId={postId}
      token={token}
      user={user}
    />
  )
}

function PostDetailContent({ postId, token, user }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { addNotification } = useNotifications()
  const { channels } = useForumChannels() || {}
  const forumOrigin = typeof location.state?.fromForum === 'string' && /^\/forum(?:\/channel\/[a-z0-9-]+)?(?:\?[^#]*)?$/.test(location.state.fromForum) ? location.state.fromForum : '/forum'
  const wrapperClass = location.state?.fromForum ? 'post-detail-wrapper post-detail-from-feed' : 'post-detail-wrapper page-enter'
  const returnTo = myContentReturnTo(location.state, forumOrigin)
  const returnLabel = returnTo.startsWith('/my-content?') ? 'My Content' : 'Forum'
  const linkedReplyId = /^#reply-([0-9a-f-]{36})$/i.exec(location.hash)?.[1]

  const backButtonRef = useRef(null)
  const postMenuRef = useRef(null)
  const repliesRef = useRef(null)
  const replyHeadingRef = useRef(null)
  const storyRef = useRef(null)
  const discussionRef = useRef(null)
  const replyCompositionRef = useRef(null)
  const replySubmittingRef = useRef(false)
  const postLikePendingRef = useRef(false)
  const deletePendingRef = useRef(false)
  const postSavingRef = useRef(false)
  const pendingEditUploads = useRef(new Set())
  const editImageUrls = useRef(new Set())

  useEffect(() => {
    const dismiss = event => {
      const menu = postMenuRef.current
      if (menu?.open && !menu.contains(event.target)) menu.open = false
    }
    const escape = event => {
      const menu = postMenuRef.current
      if (event.key === 'Escape' && menu?.open) {
        menu.open = false
        menu.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', escape) }
  }, [])

  // Backend data
  const [post, setPost] = useState(() =>
    location.state?.fromForum ? cachedFeedPost(token || 'guest', forumOrigin, postId) : null)
  const [commentsReady, setCommentsReady] = useState(false)
  const [comments, setComments] = useState([])
  const [likedComments, setLikedComments] = useState([])
  const [dislikedComments, setDislikedComments] = useState([])
  const [commentLikeReady, setCommentLikeReady] = useState(!token)
  const [sort, setSort] = useState('oldest')

  // General UI
  const [layout, setLayout] = useState(readPostLayout)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [signInPrompt, setSignInPrompt] = useState(null)
  const [reportTarget, setReportTarget] = useState(null)

  // Replies
  const [replyDrafts, setReplyDrafts] = useState(() => {
    const resume = location.state?.resumePostReply
    return token && resume?.postId === postId && typeof resume.rootDraft === 'string'
      ? { post: resume.rootDraft.slice(0, 2000) }
      : {}
  })
  const [replyTarget, setReplyTarget] = useState(null)
  const [newReplyId, setNewReplyId] = useState(null)
  const [submittingDraft, setSubmittingDraft] = useState(null)

  // Likes
  const [isLiked, setIsLiked] = useState(false)
  const [isDisliked, setIsDisliked] = useState(false)
  const [isLiking, setIsLiking] = useState(false)
  const [isLikeStatusReady, setIsLikeStatusReady] =
    useState(false)

  // Post controls
  const [postEdit, setPostEdit] = useState(null)
  const [editErrors, setEditErrors] = useState({})
  const [uploading, setUploading] = useState(false)
  const isEditingPost = Boolean(postEdit)
  const [isSavingPost, setIsSavingPost] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [confirmCancelEdit, setConfirmCancelEdit] = useState(false)
  const [replyEdits, setReplyEdits] = useState({})
  const [confirmCancelReply, setConfirmCancelReply] = useState(null)
  const replyEditDirty = Object.values(replyEdits).some(draft => draft.text !== draft.original)
  const editChanges = postEdit ? changedPostFields(postEdit.original, postEdit.fields) : {}
  const editDirty = uploading || Object.keys(editChanges).length > 0
  const hasUnsavedEdits = editDirty || replyEditDirty
  const editBlocker = useBlocker(hasUnsavedEdits)

  function chooseLayout(value) {
    setLayout(value)
    try {
      window.sessionStorage.setItem(postLayoutKey, value)
    } catch {
      // The layout still works when the browser disables session storage.
    }
  }

  useEffect(() => {
    if (!hasUnsavedEdits) return undefined
    const beforeUnload = event => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [hasUnsavedEdits])

  useEffect(() => {
    const uploads = pendingEditUploads.current
    const urls = editImageUrls.current
    return () => {
      releaseEditImageUrls(urls)
      if (!postSavingRef.current) discardEditUploads(uploads, token)
    }
  }, [token])

  useLayoutEffect(() => {
    const heading = replyHeadingRef.current
    const repliesSection = repliesRef.current
    if (!heading || !repliesSection) return undefined
    const update = () => repliesSection.style.setProperty('--reply-toolbar-height', `${heading.getBoundingClientRect().height}px`)
    update()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(heading)
    window.addEventListener('resize', update)
    return () => { observer?.disconnect(); window.removeEventListener('resize', update) }
  }, [isLoading, loadError])

  useLayoutEffect(() => {
    const heading = replyHeadingRef.current
    const shell = heading?.closest('.app-shell')
    if (!heading || !shell) return undefined
    let frame = 0
    const update = () => {
      frame = 0
      const outer = shell.getBoundingClientRect()
      const inner = heading.getBoundingClientRect()
      heading.style.setProperty('--post-background-size', `${outer.width}px ${outer.height}px`)
      heading.style.setProperty('--post-background-position', `${outer.left - inner.left}px ${outer.top - inner.top}px`)
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
    observer?.observe(shell)
    observer?.observe(heading)
    return () => { observer?.disconnect(); window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule); if (frame) cancelAnimationFrame(frame) }
  }, [layout, isEditingPost, isLoading, loadError])

  // ======================================================
  // LOAD POST, COMMENTS, AND LIKE STATUS
  // ======================================================

  const resumeReply = useEffectEvent((loadedComments) => {
    const { resumePostReply, ...rest } = location.state || {}
    if (!token || resumePostReply?.postId !== postId) return

    const target = loadedComments.find(comment => comment.id === resumePostReply.replyId)
    if (resumePostReply.replyId && (!target || target.deletedAt)) {
      setFeedback('This reply is no longer available.')
    } else {
      setReplyTarget(target ? normalizeComment(target) : null)
      setNewReplyId(target?.id ?? null)
    }
    const { pathname, search, hash } = location
    navigate({ pathname, search, hash }, { replace: true, state: rest, preventScrollReset: true })
  })

  useEffect(() => {
    const controller = new AbortController()


    async function load() {
      try {
        const [, loadedComments] = await Promise.all([
          getForumPost(postId, controller.signal).then(result => {
            if (controller.signal.aborted) return
            setPost(result)
            setIsLoading(false)
          }),
          getAllForumComments(postId, controller.signal).then(result => {
            if (controller.signal.aborted) return
            setComments(result)
            setCommentsReady(true)
            return result
          }),
        ])
        if (controller.signal.aborted) return

        resumeReply(loadedComments)

        // Read the real user's like state from PostgreSQL.
        if (token) {
          try {
            const status = await getMyCommentLikes(postId, token, controller.signal)
            if (!controller.signal.aborted) { setLikedComments(status.ids); setDislikedComments(status.dislikedIds ?? []); setCommentLikeReady(true) }
          } catch (error) {
            if (!controller.signal.aborted) setFeedback(`Could not load reply likes: ${error.message}`)
          }
          try {
            const result = await getMyForumLike(
              postId,
              token,
              controller.signal,
            )

            if (!controller.signal.aborted) {
              setIsLiked(Boolean(result.liked))
              setIsDisliked(Boolean(result.disliked))
            }
          } catch (error) {
            if (!controller.signal.aborted) {
              setFeedback(
                `Could not load your like state: ${error.message}`
              )
            }
          }
        }

        if (!controller.signal.aborted) {
          setIsLikeStatusReady(true)
        }

      } catch (error) {
        if (controller.signal.aborted) return

        setLoadError(error.status === 404 ? 'Post not found.' : error.message || 'Unable to retrieve post.')

        setIsLoading(false)
      }
    }

    load()

    return () => controller.abort()
  }, [postId, token])

  // ======================================================
  // DERIVED DATA
  // ======================================================

  const isOwner = Boolean(
    !isLoading && user?.id &&
    post?.author?.id &&
    user.id === post.author.id
  )

  const authorName =
    post?.author?.displayName ||
    post?.author?.username ||
    'Unknown User'

  const channel = channels?.find((item) =>
    item.name?.toLowerCase() === post?.game?.trim().toLowerCase() ||
    item.aliases?.includes(post?.game?.trim().toLowerCase())
  )

  const postTime = post?.createdAt
    ? new Date(post.createdAt).toLocaleString()
    : ''

  const replies = useMemo(
    () => comments.map(normalizeComment),
    [comments],
  )
  const unresolvedReplies = useMemo(() => {
    const byId = new Map(replies.map(reply => [reply.id, reply]))
    return replies.filter(reply => {
      const seen = new Set([reply.id])
      let parent = reply.parentReplyId
      while (parent) {
        if (seen.has(parent) || !byId.has(parent)) return true
        seen.add(parent)
        parent = byId.get(parent).parentReplyId
      }
      return false
    })
  }, [replies])
  const unresolvedIds = useMemo(() => new Set(unresolvedReplies.map(reply => reply.id)), [unresolvedReplies])
  const roots = useMemo(() => replies.filter((reply) => !reply.parentReplyId || unresolvedIds.has(reply.id)).sort((a, b) => {
    const time = (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0)
    const idOrder = a.id.localeCompare(b.id)
    if (sort === 'popular') return (Number(b.likeCount) || 0) - (Number(a.likeCount) || 0) || time || idOrder
    return sort === 'newest' ? -time || -idOrder : time || idOrder
  }), [replies, sort, unresolvedIds])

  const linkedReplyAvailable = Boolean(linkedReplyId && replies.some(reply => reply.id === linkedReplyId))

  useEffect(() => {
    if (!linkedReplyId || linkedReplyAvailable || !commentsReady || isLoading || loadError) return undefined
    const controller = new AbortController()
    // A notification can point to a reply added after the open post loaded.
    void getAllForumComments(postId, controller.signal).then(result => {
      if (controller.signal.aborted || !result.some(reply => reply.id === linkedReplyId)) return
      setComments(current => {
        const known = new Set(current.map(reply => reply.id))
        return [...current, ...result.filter(reply => !known.has(reply.id))]
      })
    }).catch(() => {})
    return () => controller.abort()
  }, [linkedReplyId, linkedReplyAvailable, commentsReady, isLoading, loadError, location.key, postId])

  useLayoutEffect(() => {
    if (!linkedReplyAvailable || !commentsReady || isLoading || loadError) return
    const target = document.getElementById(`reply-${linkedReplyId}`)
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'start' })
  }, [linkedReplyId, linkedReplyAvailable, commentsReady, isLoading, loadError, location.key])

  // ======================================================
  // REPLIES
  // ======================================================

  function signInForInteraction() {
    const { pathname, search, hash } = location
    const state = { ...location.state }
    if (signInPrompt.action === 'reply' || replyDrafts.post) {
      state.resumePostReply = { postId, replyId: signInPrompt.replyId ?? null }
      if (replyDrafts.post) state.resumePostReply.rootDraft = replyDrafts.post
    }
    navigate('/signin', { replace: true, state: { from: { pathname, search, hash, state } } })
  }

  function handleReply(reply) {
    if (!token) {
      setSignInPrompt({ action: 'reply', replyId: reply.id })
      return
    }
    setReplyTarget(current => current?.id === reply.id ? null : reply)
    setFeedback('')
  }

  async function addReply(event, target) {
    event.preventDefault()

    if (!post || isLoading || !commentsReady || replySubmittingRef.current) return
    const draftKey = target?.id ?? 'post'
    const content = replyDrafts[draftKey]?.trim()

    if (!content || content.length > 2000) {
      setFeedback(
        'Comment must contain 1–2000 characters.'
      )
      return
    }

    if (!token) {
      setSignInPrompt({ action: 'reply', replyId: target?.id ?? null })
      return
    }

    replySubmittingRef.current = true
    setSubmittingDraft(draftKey)

    try {
      const saved = await createForumComment(
        post.id,
        content,
        token,
        target?.id,
      )

      setComments((current) => current.some(item => item.id === saved.id) ? current : [...current, saved])
      if (target) {
        setNewReplyId(saved.id)
        setReplyTarget(current => current?.id === target.id ? null : current)
      }
      setReplyDrafts(current => ({ ...current, [draftKey]: '' }))
      setFeedback('')
      addNotification({ type: 'success', title: 'Reply posted', message: 'Reply posted successfully.' })
    } catch (error) {
      setFeedback(error.message)
    } finally {
      replySubmittingRef.current = false
      setSubmittingDraft(null)
    }
  }

  async function handleEditComment(reply, content) {
    if (!token) {
      throw new Error(
        'Please sign in to edit comments.'
      )
    }

    if (user?.id !== reply.authorId) throw new Error('You can only edit your own replies.')

    const updated = await updateForumComment(
      post.id,
      reply.id,
      content,
      token,
    )

    setComments((current) =>
      current.map((item) =>
        item.id === reply.id ? { ...item, content: updated.content } : item
      )
    )

    setFeedback('Comment updated.')
  }

  function finishReplyEdit(id) {
    setReplyEdits(current => { const next = { ...current }; delete next[id]; return next })
  }

  async function handleCommentLike(reply, reaction = 'like') {
    if (!token) { setSignInPrompt({ action: 'reaction' }); return }
    const votes = reaction === 'dislike' ? dislikedComments : likedComments
    const result = await setCommentLike(post.id, reply.id, !votes.includes(reply.id), token, reaction)
    const updateIds = (ids, active) => active ? [...new Set([...ids, reply.id])] : ids.filter(id => id !== reply.id)
    setLikedComments(ids => updateIds(ids, result.liked))
    setDislikedComments(ids => updateIds(ids, result.disliked))
    setComments(items => items.map(item => item.id === reply.id
      ? { ...item, likeCount: result.likeCount, dislikeCount: result.dislikeCount }
      : item))
  }

  async function handleDeleteComment(reply) {
    if (!token) {
      throw new Error(
        'Please sign in to delete comments.'
      )
    }

    const result = await deleteForumComment(
      post.id,
      reply.id,
      token,
    )

    invalidateForumFeedCache()

    setComments((current) =>
      result.tombstone ? current.map(item => item.id === reply.id ? { ...item, content: '', author: null, deletedAt: new Date().toISOString(), likeCount: 0 } : item) : current.filter(item => !(result.removedIds || [reply.id]).includes(item.id))
    )

    if (replyTarget?.id === reply.id) setReplyTarget(null)
    setFeedback('Comment deleted.')
  }

  // ======================================================
  // POST LIKES
  // ======================================================

  async function handlePostReaction(reaction) {
    if (!token) {
      setSignInPrompt({ action: 'reaction' })
      return
    }

    if (!post || postLikePendingRef.current) return

    postLikePendingRef.current = true
    setIsLiking(true)
    setFeedback('')

    try {
      const status = await getMyForumLike(
        post.id,
        token,
      )

      const selecting = reaction === 'dislike' ? !status.disliked : !status.liked
      const result = !selecting
        ? await unlikeForumPost(post.id, token, reaction)
        : await likeForumPost(post.id, token, reaction)

      setIsLiked(selecting && reaction === 'like')
      setIsDisliked(selecting && reaction === 'dislike')
      invalidateForumFeedCache()
      setIsLikeStatusReady(true)

      setPost((current) => ({
        ...current,
        likeCount: Number(result.likeCount) || 0,
        dislikeCount: Number(result.dislikeCount) || 0,
      }))

    } catch (error) {
      setFeedback(error.message)
    } finally {
      postLikePendingRef.current = false
      setIsLiking(false)
    }
  }

  // ======================================================
  // EDIT AND DELETE POST
  // ======================================================

  function beginEditingPost() {
    const original = postEditFields(post)
    setPostEdit({ original, fields: original, bodyImages: original.media.filter(item => item.placement === 'body'), imageSources: {} })
    setEditErrors({})
    setFeedback('')
  }

  function changeEditFields(changes) {
    setPostEdit(current => current && { ...current, fields: { ...current.fields, ...changes } })
    setEditErrors({})
    setFeedback('')
  }

  function changeAttachment(field, value) {
    if (field === 'media') {
      const uploads = pendingEditUploads.current
      for (const id of uploads) {
        if (!value.some(item => item.id === id) && !postEdit.bodyImages.some(item => item.id === id)) {
          uploads.delete(id)
          void removePostMedia(id, token).catch(() => {})
        }
      }
      for (const { id } of value) {
        if (!postEdit.original.media.some(item => item.id === id)) uploads.add(id)
      }
      value = [...value, ...postEdit.fields.media.filter(item => item.placement === 'body')]
    }
    changeEditFields({ [field]: value })
  }

  function registerBodyImage(id, file) {
    const url = URL.createObjectURL(file)
    const image = { id, kind: 'image', placement: 'body' }
    pendingEditUploads.current.add(id)
    editImageUrls.current.add(url)
    setPostEdit(current => current && { ...current, bodyImages: [...current.bodyImages, image],
      imageSources: { ...current.imageSources, [id]: url } })
  }

  function changePostBody(content, contentFormat, imageIds = []) {
    setPostEdit(current => current && { ...current, fields: { ...current.fields, content,
      contentFormat: contentFormat ?? current.fields.contentFormat,
      media: mediaWithBodyImages(current.fields.media, current.bodyImages, imageIds) } })
    setEditErrors({})
    setFeedback('')
  }

  function discardPostEdit() {
    discardEditUploads(pendingEditUploads.current, token)
    releaseEditImageUrls(editImageUrls.current)
    setConfirmCancelEdit(false)
    setPostEdit(null)
    setFeedback('')
  }

  async function savePost(event) {
    event.preventDefault()

    if (!isOwner || !token || postSavingRef.current || uploading || !postEdit) {
      return
    }

    const errors = validatePostFields(postEdit.fields)
    setEditErrors(errors)
    if (Object.keys(errors).length || !editDirty) {
      return
    }

    postSavingRef.current = true
    setIsSavingPost(true)
    setFeedback('')

    try {
      const updated = await updateForumPost(
        post.id,
        editChanges,
        token,
      )

      invalidateForumFeedCache()

      setPost(updated)
      for (const { id } of postEdit.fields.media) pendingEditUploads.current.delete(id)
      discardEditUploads(pendingEditUploads.current, token)
      releaseEditImageUrls(editImageUrls.current)
      setPostEdit(null)

      setFeedback('Post updated successfully.')
    } catch (error) {
      setFeedback(error.message)
    } finally {
      postSavingRef.current = false
      setIsSavingPost(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deletePendingRef.current) return
    deletePendingRef.current = true
    setIsDeleting(true)
    setDeleteError('')
    try {
      if (!token) throw new Error('Please sign in to delete content.')
      if (deleteTarget.reply) {
        await handleDeleteComment(deleteTarget.reply)
        setDeleteTarget(null)
      } else {
        if (!isOwner) throw new Error('Only the post owner can delete it.')
        await deleteForumPost(post.id, token)
        invalidateForumFeedCache()
        setDeleteTarget(null)
        navigate(returnTo, { replace: true, state: { restoreForumFeed: true } })
      }
    } catch (error) {
      setDeleteError(error.message || 'Unable to delete. Please try again.')
    } finally {
      deletePendingRef.current = false
      setIsDeleting(false)
    }
  }

  function renderComposer(target = null) {
    const draftKey = target?.id ?? 'post'
    const text = replyDrafts[draftKey] ?? ''
    const inputId = target ? `reply-to-${target.id}` : 'post-reply'
    const label = target ? `Reply to ${target.author}` : 'Add a reply'
    const sending = submittingDraft === draftKey
    const canSubmit = text.trim() && !isLoading && commentsReady && submittingDraft === null
    return (
      <form key={draftKey} className={target ? 'reply-form' : 'reply-form post-reply-form'} onSubmit={event => addReply(event, target)}>
        <label className="sr-only" htmlFor={inputId}>{label}</label>
        <textarea
          id={inputId}
          autoFocus={Boolean(target)}
          rows={target ? 3 : 1}
          value={text}
          maxLength={2000}
          placeholder={`${label}…`}
          disabled={sending}
          onCompositionStart={() => { replyCompositionRef.current = draftKey }}
          onCompositionEnd={() => { replyCompositionRef.current = null }}
          onBlur={() => { replyCompositionRef.current = null }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || event.isComposing || event.nativeEvent?.isComposing || replyCompositionRef.current === draftKey || event.keyCode === 229 || event.nativeEvent?.keyCode === 229) return
            event.preventDefault()
            if (canSubmit) void addReply(event, target)
          }}
          onChange={(event) => {
            const value = event.target.value
            setReplyDrafts(current => ({ ...current, [draftKey]: value }))
            setFeedback('')
          }}
        />
        <div className="reply-form-actions">
          {target && <button className="reply-target-cancel" type="button" disabled={sending}
            onClick={() => setReplyTarget(null)}>Cancel</button>}
          <button className="reply-submit-button" type="submit" disabled={!canSubmit}>
            <Send size={15} strokeWidth={2.1} aria-hidden="true" />
            <span>{sending ? 'Posting…' : 'Reply'}</span>
          </button>
        </div>
      </form>
    )
  }

  // ======================================================
  // LOADING AND ERROR VIEW
  // ======================================================

  if (loadError || !post) {
    return (
      <div {...friendsPress} className={wrapperClass} data-layout={layout}>
        <div key="detail" className="post-detail-top">
          <button className="post-back-button" type="button" aria-label={`Back to ${returnLabel}`}
            onClick={() => navigate(returnTo, { state: { restoreForumFeed: true } })}>
            <ArrowLeft size={28} aria-hidden="true" />
          </button>
          {isLoading && !loadError ? (
            <DelayedPlaceholder reserveSpace>
              <div className="post-skeleton post-detail-reading" role="status" aria-label="Loading post">
                <div className="post-detail-story">
                  <div className="post-detail-header"><div className="post-title-block">
                    <span className="post-detail-eyebrow" /><h1 aria-hidden="true"><span /></h1><p className="post-meta"><span /></p>
                  </div></div>
                  <div className="post-detail-box"><p><span /></p></div>
                  <div className="post-detail-actions"><span /></div>
                </div>
                <div className="post-detail-discussion">
                  <div className="post-replies"><div className="reply-heading"><span /></div></div>
                </div>
              </div>
            </DelayedPlaceholder>
          ) : (
            <section className="post-not-found" role="status">
              <h1>{loadError.toLowerCase().includes('not found') ? 'Post not found.' : 'Unable to load post.'}</h1>
              <p>{loadError}</p>
              <button className="post-return-button" type="button" onClick={() => navigate(returnTo, { state: { restoreForumFeed: true } })}>
                Return to {returnLabel}
              </button>
            </section>
          )}
        </div>
      </div>
    )
  }

  // ======================================================
  // MAIN POST DETAIL PAGE
  // ======================================================

  const replyHeading = (
    <div key="heading" className="reply-heading" ref={replyHeadingRef}>
      <h2>Replies</h2>
      <ForumSelect className="reply-sort" label="Sort replies" value={sort}
        options={replySortOptions} onValueChange={setSort} align="end" />
    </div>
  )
  const composer = !isEditingPost && renderComposer()

  return (
    <>
    <div {...friendsPress} className={wrapperClass} data-layout={layout}>
      <DraftNavigationDialog blocker={confirmCancelReply ? { state: 'blocked', reset: () => setConfirmCancelReply(null), proceed: () => { finishReplyEdit(confirmCancelReply); setConfirmCancelReply(null) } } : confirmCancelEdit ? { state: 'blocked', reset: () => setConfirmCancelEdit(false), proceed: discardPostEdit } : editBlocker} title="Discard changes?" description="You have unsaved changes. Are you sure you want to leave without saving?" stayLabel="Keep Editing" leaveLabel="Discard Changes" />
      <div key="detail" className="post-detail-top post-detail-top-loaded">
      <button
        className="post-back-button"
        ref={backButtonRef}
        type="button"
        aria-label={`Back to ${returnLabel}`}
        onClick={() => navigate(returnTo, { state: { restoreForumFeed: true } })}
      >
        <ArrowLeft
          size={28}
          strokeWidth={2.2}
          aria-hidden="true"
        />
      </button>

      <div className="post-detail-reading">
      <section ref={storyRef} className="post-detail-story" aria-label="Post" tabIndex={layout === 'split' ? 0 : undefined}>
      <section className="post-detail-header">
        <div className="post-title-block">
          <div className="post-layout-bar">
            {channel ? <Link className="post-detail-eyebrow" to={`/forum/channel/${channel.slug}`}>{channel.name}</Link> : <p className="post-detail-eyebrow">{post.game || 'General'}</p>}
            <div className="post-layout-switch" role="group" aria-label="Post layout">
              {postLayouts.map(({ value, label, icon: Icon }) => (
                <button key={value} type="button" aria-label={label} title={label}
                  aria-pressed={layout === value} onClick={() => chooseLayout(value)}>
                  <Icon size={16} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {isEditingPost ? <input className="post-edit-title" form="post-edit-form" aria-label="Post title"
            value={postEdit.fields.title} maxLength={120} disabled={isSavingPost} aria-invalid={Boolean(editErrors.title)}
            aria-describedby={editErrors.title ? 'edit-title-error' : undefined}
            onChange={event => changeEditFields({ title: event.target.value })} /> : <h1>{post.title}</h1>}
          {isEditingPost && editErrors.title && <span id="edit-title-error" className="field-error" role="alert">{editErrors.title}</span>}
          <div className="post-meta post-author-line">
            {post.author?.id && <ProfilePreview person={{ ...post.author, name: authorName }} />}
            <span>{authorName}{postTime && ` · ${postTime}`}</span>
          </div>
          {!isEditingPost && post.tags?.length > 0 && <div className="post-tag-strip" role="group" aria-label="Post tags">{post.tags.map(tag =>
            <span className="post-tag" key={tag}>{tag}</span>)}</div>}
        </div>
        <div className="post-header-follow" hidden={isEditingPost}><PostFollowButton postId={post.id} className="post-toolbar-button" /></div>
        {isEditingPost && <span className="post-edit-status">Editing</span>}
      </section>

      <div
        className="post-detail-feedback"
        aria-live="polite"
      >
        {feedback}
      </div>

      {/* Post content and voting */}
      <section
        className="post-content-row"
        aria-label="Post details"
      >
        <article className="post-detail-box">
          {isEditingPost ? (
            <form id="post-edit-form" className="post-edit-form" onSubmit={savePost}>
              <PostTags tags={postEdit.fields.tags} disabled={isSavingPost}
                onChange={tags => changeEditFields({ tags })} />
              <AttachmentEditor media={postEdit.fields.media.filter(item => item.placement !== 'body')} publishedMedia={postEdit.original.media}
                maxAttachments={4 - postEdit.fields.media.filter(item => item.placement === 'body').length}
                linkUrl={postEdit.fields.linkUrl} onChange={changeAttachment} token={token}
                busy={isSavingPost || uploading} uploading={uploading} onUploading={setUploading} error={editErrors.linkUrl} />
              <Suspense fallback={<p role="status">Loading editor…</p>}>
                <PostBodyEditor value={postEdit.fields.content} contentFormat={postEdit.fields.contentFormat}
                  media={postEdit.fields.media} imageSources={postEdit.imageSources} token={token}
                  onChange={changePostBody} onImageUploaded={registerBodyImage} onUploading={setUploading}
                  disabled={isSavingPost || uploading} error={editErrors.content} />
              </Suspense>
              <div className="post-edit-actions">
                <button className="reply-target-cancel" type="button" disabled={isSavingPost} onClick={() => { if (editDirty) setConfirmCancelEdit(true); else discardPostEdit() }}>Cancel</button>
                <button className="reply-submit-button" type="submit" disabled={isSavingPost || uploading || !editDirty}>{isSavingPost ? 'Saving...' : 'Save Changes'}</button>
              </div>
            </form>
          ) : (
            <>
              <PublishedAttachments content={post.content} contentFormat={post.contentFormat} media={post.media} linkUrl={post.linkUrl} />
            </>
          )}
        </article>

        {!isEditingPost && <div
          className="post-detail-actions"
          aria-label="Post actions"
        >
          <button
            className={`post-icon-button ${
              isLiked
                ? 'post-icon-button-active'
                : ''
            }`}
            type="button"
            onClick={() => handlePostReaction('like')}
            disabled={
              isLiking || !isLikeStatusReady
            }
            aria-pressed={isLiked}
            aria-label={
              isLiked
                ? 'Unlike post'
                : 'Like post'
            }
          >
            <ThumbsUp
              size={16}
              strokeWidth={2.1}
              aria-hidden="true"
            />
            <span>
              {Number(post.likeCount) || 0}
            </span>
          </button>

          <button
            className={`post-icon-button ${isDisliked ? 'post-icon-button-active' : ''}`}
            type="button"
            onClick={() => handlePostReaction('dislike')}
            disabled={isLiking || !isLikeStatusReady}
            aria-pressed={isDisliked}
            aria-label={isDisliked ? 'Remove dislike' : 'Dislike post'}
          >
            <ThumbsDown
              size={16}
              aria-hidden="true"
            />
            <span>{Number(post.dislikeCount) || 0}</span>
          </button>

          <details className="post-more-menu" ref={postMenuRef}>
            <summary aria-label="More post actions"><MoreHorizontal size={18} aria-hidden="true" /></summary>
            <div className="post-more-options">
              <button type="button" onClick={(event) => { const details = event.currentTarget.closest('details'); setReportTarget({ commentId: null, focus: details?.querySelector('summary') }); if (details) details.open = false }}><Flag size={15} aria-hidden="true" /> Report</button>
              {isOwner && <button type="button" onClick={() => { if (postMenuRef.current) postMenuRef.current.open = false; beginEditingPost() }}><Pencil size={15} aria-hidden="true" /> Edit</button>}
              {isOwner && <button type="button" onClick={() => { const focus = postMenuRef.current?.querySelector('summary'); if (postMenuRef.current) postMenuRef.current.open = false; setDeleteError(''); setDeleteTarget({ reply: null, focus }) }}><Trash2 size={15} aria-hidden="true" /> Delete</button>}
            </div>
          </details>
        </div>}
      </section>
      </section>
      <section ref={discussionRef} className="post-detail-discussion" aria-label="Replies" tabIndex={layout === 'split' ? 0 : undefined}>
      <div
        className="post-replies"
        ref={repliesRef}
      >
        {layout === 'split' ? [replyHeading, composer] : [composer, replyHeading]}
        <div className="reply-list" aria-busy={!commentsReady}>
        {unresolvedReplies.length > 0 && <p role="status">Some replies have missing or invalid parent references and are shown separately.</p>}
        {commentsReady && replies.length === 0 && <p className="post-replies-empty">No replies yet.</p>}
        {roots.map((reply) => (
          <ReplyItem key={reply.id} reply={reply} replies={unresolvedIds.has(reply.id) ? [reply] : replies.filter(item => !unresolvedIds.has(item.id))} newReplyId={newReplyId}
            linkedReplyId={linkedReplyId} replyLinkKey={linkedReplyId ? location.key : undefined}
            editDrafts={replyEdits} onBeginEdit={item => setReplyEdits(current => ({ ...current, [item.id]: { original: item.content, text: item.content } }))} onChangeEdit={(id, text) => setReplyEdits(current => ({ ...current, [id]: { ...current[id], text } }))} onCancelEdit={id => { if (replyEdits[id].text !== replyEdits[id].original) setConfirmCancelReply(id); else finishReplyEdit(id) }} onFinishEdit={finishReplyEdit} onReply={handleReply} onEdit={handleEditComment} onDelete={(comment, focus) => { setDeleteError(''); setDeleteTarget({ reply: comment, focus }) }} onReport={(comment, focus) => setReportTarget({ commentId: comment.id, focus })} currentUserId={user?.id} dislikedIds={dislikedComments} liked={likedComments.includes(reply.id)} likeReady={commentLikeReady} onLike={handleCommentLike}
            replyTarget={replyTarget} renderComposer={renderComposer} />
        ))}
        </div>
      </div>
      </section>
      {signInPrompt && <ConfirmationModal title={signInPrompt.action === 'reply' ? 'Sign in to reply' : 'Sign in to react'}
        message={signInPrompt.action === 'reply' ? 'Sign in to continue your reply on this post.' : 'After signing in, you can return to this post and choose your reaction.'}
        cancelLabel="Continue reading" confirmLabel="Sign In" onCancel={() => setSignInPrompt(null)} onConfirm={signInForInteraction} />}
      {deleteTarget && <ConfirmationModal title={deleteTarget.reply ? 'Delete this reply?' : 'Delete this post?'} message={deleteTarget.reply ? "This action cannot be undone. Your reply will be removed, but other users' replies will remain visible." : 'This permanently deletes this post and all its replies.'} confirmLabel={deleteTarget.reply ? 'Delete Reply' : 'Delete Post'} destructive busy={isDeleting} error={deleteError} returnFocus={deleteTarget.focus} onCancel={() => { if (!deletePendingRef.current) setDeleteTarget(null) }} onConfirm={confirmDelete} />}
      {reportTarget && <ReportDialog target={reportTarget} onCancel={() => setReportTarget(null)} onSubmit={(payload) => {
        if (!token) throw new Error('Please sign in to report content.')
        return reportForumContent(post.id, reportTarget.commentId, payload, token)
      }} />}


      </div>
      </div>
    </div>
    <PostScrollTop storyRef={storyRef} discussionRef={discussionRef} backButtonRef={backButtonRef} layout={layout} />
    </>
  )
}

export default PostDetail
