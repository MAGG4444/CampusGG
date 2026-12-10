import { POST_BODY_LIMIT, safePostLink } from './postMarkdown.js'

export function validatePostFields({ title, content, linkUrl, media }) {
  const errors = {}
  if (title.trim().length < 3) errors.title = 'Title must be at least 3 characters.'
  if (title.trim().length > 120) errors.title = 'Title must be 120 characters or less.'
  if (!content.trim() && !linkUrl.trim() && !media.length) {
    errors.content = 'Write something, add a link or attach media.'
  }
  if (content.length > POST_BODY_LIMIT) errors.content = 'Post content must be 10,000 characters or less.'
  if (media.length > 4) errors.content = 'Choose up to four attachments per post, including body images.'
  if (linkUrl.trim() && !safePostLink(linkUrl)) errors.linkUrl = 'Enter a full http:// or https:// link.'
  return errors
}

export function postEditFields(post) {
  return {
    title: post.title,
    content: post.content ?? '',
    contentFormat: post.contentFormat ?? 'plain',
    tags: post.tags ?? [],
    linkUrl: post.linkUrl ?? '',
    media: (post.media ?? []).map(({ id, kind, placement }) => placement === 'body' ? { id, kind, placement } : { id, kind }),
  }
}

export function mediaWithBodyImages(media, availableImages, imageIds) {
  const previous = media.filter(item => item.placement === 'body')
  const inBody = imageIds.map(id => availableImages.find(image => image.id === id)).filter(Boolean)
  if (previous.length === inBody.length && previous.every((item, index) => item.id === inBody[index].id)) return media
  return [...media.filter(item => item.placement !== 'body'), ...inBody]
}

export function changedPostFields(original, edited) {
  const changes = {}
  for (const key of Object.keys(original)) {
    const value = edited[key]
    const different = Array.isArray(value)
      ? JSON.stringify(original[key]) !== JSON.stringify(value)
      : original[key] !== value
    if (different) changes[key] = value
  }
  if ('title' in changes) changes.title = changes.title.trim()
  if ('linkUrl' in changes) changes.linkUrl = changes.linkUrl.trim() || null
  return changes
}
