import { MessageCircle, ThumbsUp } from 'lucide-react'

export const forumActivityText = {
  post_like: 'liked your post',
  reply_like: 'liked your reply in',
  post_reply: 'replied to your post',
  reply_reply: 'replied to your reply in',
  post_follow: 'followed your post',
}

const toastTitles = {
  post_like: 'New post like',
  reply_like: 'New reply like',
  post_reply: 'New post reply',
  reply_reply: 'New reply to your comment',
}

export function forumNotificationTarget({ postId, replyId }) {
  const postPath = `/forum/${encodeURIComponent(postId)}`
  return replyId ? `${postPath}#reply-${encodeURIComponent(replyId)}` : postPath
}

export function forumActivityToast(item) {
  if (item.readAt || !Object.hasOwn(toastTitles, item.kind)) return null
  return {
    id: `forum-activity-${item.id}`,
    type: 'info',
    icon: item.kind.endsWith('_like') ? ThumbsUp : MessageCircle,
    title: toastTitles[item.kind],
    message: `${item.actorName} ${forumActivityText[item.kind]} “${item.postTitle}”.`,
    target: forumNotificationTarget({
      postId: item.postId,
      replyId: item.kind === 'reply_like' || item.kind === 'reply_reply' ? item.replyId : null,
    }),
  }
}
