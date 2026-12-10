import { removePostMedia } from '../api/forumMedia.js'
import { listDrafts } from './draftStorage.js'

export function releaseUnusedDraftMedia(media, userId, token) {
  if (!media?.length || !userId || !token) return
  try {
    const { drafts, invalidCount } = listDrafts(userId)
    if (invalidCount) return
    const saved = new Set(drafts.flatMap(draft => draft.formData.media || []).map(item => item.id))
    for (const id of new Set(media.map(item => item.id))) {
      if (!saved.has(id)) void removePostMedia(id, token).catch(() => {})
    }
  } catch {
    // Keep uploads when local storage cannot confirm which drafts use them.
  }
}
