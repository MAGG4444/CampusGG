import { MessageCircle, ThumbsUp } from 'lucide-react'

export const forumActivityText = {
  post_like: 'liked your post',
  reply_like: 'liked your reply',
  post_reply: 'replied to your post',
  reply_reply: 'replied to your reply',
  post_follow: 'followed your post',
}

export function forumNotificationTarget({ postId, replyId }) {
  const postPath = `/forum/${encodeURIComponent(postId)}`
  return replyId ? `${postPath}#reply-${encodeURIComponent(replyId)}` : postPath
}

export function forumActivityToast(item) {
  if (item.readAt || item.kind === 'post_follow' || !Object.hasOwn(forumActivityText, item.kind)) return null
  return {
    id: `forum-activity-${item.id}`,
    type: 'info',
    icon: item.kind.endsWith('_like') ? ThumbsUp : MessageCircle,
    title: `${item.actorName} ${forumActivityText[item.kind]}`,
    message: item.kind === 'post_like' ? item.postTitle : item.replyPreview,
    target: forumNotificationTarget({
      postId: item.postId,
      replyId: item.kind === 'reply_like' || item.kind === 'reply_reply' ? item.replyId : null,
    }),
  }
}
