import test from 'node:test'
import assert from 'node:assert/strict'
import { enqueueNotification, MAX_VISIBLE_NOTIFICATIONS } from '../src/components/notifications/notificationQueue.js'
import { forumActivityToast } from '../src/utils/forumNotificationPresentation.js'

test('urgent notifications are queued ahead of waiting informational notifications', () => {
  const first = { id: '1', type: 'info' }
  const second = { id: '2', type: 'success' }
  const waiting = { id: '3', type: 'info' }
  const error = { id: '4', type: 'error' }
  const queue = enqueueNotification([first, second, waiting], error)
  assert.equal(MAX_VISIBLE_NOTIFICATIONS, 2)
  assert.deepEqual(queue.map((item) => item.id), ['1', '2', '4', '3'])
  assert.equal(queue.filter((item) => item.type === 'error').length, 1)
})

test('unread likes and replies produce forum toasts while post follows stay in the inbox', () => {
  const item = { id: 'event-id', postId: 'post-id', replyId: 'reply-id', actorName: 'Campus Player', postTitle: 'Looking for a squad', replyPreview: 'Meet at eight?', readAt: null }
  const messages = {
    post_like: 'liked your post',
    reply_like: 'liked your reply',
    post_reply: 'replied to your post',
    reply_reply: 'replied to your reply',
  }
  for (const [kind, text] of Object.entries(messages)) {
    const toast = forumActivityToast({ ...item, kind })
    assert.equal(toast.id, 'forum-activity-event-id')
    assert.equal(toast.type, 'info')
    assert.equal(toast.title, `Campus Player ${text}`)
    assert.equal(toast.message, kind === 'post_like' ? item.postTitle : item.replyPreview)
    assert.equal(toast.target, kind.startsWith('reply_') ? '/forum/post-id#reply-reply-id' : '/forum/post-id')
  }
  assert.equal(forumActivityToast({ ...item, kind: 'post_follow' }), null)
  assert.equal(forumActivityToast({ ...item, kind: 'post_reply', replyPreview: null }).message, null)
  assert.equal(forumActivityToast({ ...item, kind: 'post_reply', readAt: '2026-12-09T00:00:00Z' }), null)
})
