const PREFIX = 'campusgg-draft:v1:'

export const draftDefaults = {
  lobby: {
    lobbyName: '',
    tags: ['All Categories'], game: '', skillLevel: '', neededRoles: [],
    details: '', participantLimit: 'unlimited', visibility: 'public',
  },
  post: {
    title: '', game: '', channelSlug: '', content: '', visibility: 'Public',
    tags: [], linkUrl: '', media: [],
  },
}

const tags = ['All Categories', 'Strategy', 'LFG', 'Meta Analysis', 'Tournaments']
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const isId = (value) => typeof value === 'string' && value.trim().length > 0
const isDate = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value))

// Only known form fields cross the persistence boundary; never copy auth/session data.
function sanitizeForm(type, data) {
  if (!Object.hasOwn(draftDefaults, type) || !isObject(data)) throw new Error('Invalid draft data.')
  let source = data
  if (typeof data.subtitle === 'string' && data.subtitle.trim()) {
    if (type === 'post') {
      // Older post drafts stored a separate subtitle.
      source = { ...data, content: [data.subtitle.trim(), data.content].filter(Boolean).join('\n\n') }
    } else if (data.details === undefined || (typeof data.details === 'string' && !data.details.trim())) {
      // Keep the summary from lobby drafts that had no long description.
      source = { ...data, details: data.subtitle.trim() }
    }
  }
  if (type === 'post' && source.tags === undefined && tags.includes(source.tag) && source.tag !== 'All Categories') {
    source = { ...source, tags: [source.tag] }
  }
  const result = {}
  for (const [field, defaultValue] of Object.entries(draftDefaults[type])) {
    const value = source[field] === undefined ? defaultValue : source[field]
    if (field === 'participantLimit') {
      if (!['unlimited', 2, 5, 10, 20, 50, 100].includes(value)) throw new Error('Invalid participant limit.')
    } else if (field === 'media') {
      if (!Array.isArray(value) || value.length > 4 || !value.every(item =>
        isObject(item) && isId(item.id) && ['image', 'video'].includes(item.kind))) {
        throw new Error('Invalid draft attachments.')
      }
      result.media = value.map(({ id, kind }) => ({ id, kind }))
      continue
    } else if (Array.isArray(defaultValue)) {
      if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
        throw new Error('Invalid draft list.')
      }
    } else if (typeof value !== 'string') {
      throw new Error('Invalid draft field.')
    }
    result[field] = Array.isArray(value) ? [...value] : value
  }
  if (type === 'lobby' && !result.game.trim()) result.neededRoles = []
  if (type === 'post' && (result.tags.length > 5 || result.tags.some(tag => !tag.trim() || tag.length > 24))) {
    throw new Error('Invalid post tags.')
  }
  const selectedTags = type === 'lobby' ? result.tags : []
  const visibility = type === 'lobby'
    ? ['public', 'private', 'friends']
    : ['Public', 'Private', 'Visible to Lobby Members']
  if (!selectedTags.every((tag) => tags.includes(tag)) || !visibility.includes(result.visibility)) {
    throw new Error('Invalid draft options.')
  }
  return result
}

function userPrefix(userId) {
  if (!isId(userId)) throw new Error('Please sign in to manage drafts.')
  return `${PREFIX}${encodeURIComponent(userId)}:`
}

function draftKey(userId, id) {
  if (!isId(id)) throw new Error('Invalid draft ID.')
  return `${userPrefix(userId)}${encodeURIComponent(id)}`
}

function parseDraft(raw, userId, key) {
  const draft = JSON.parse(raw)
  if (!isObject(draft) || draft.userId !== userId || !isId(draft.id)
    || !isDate(draft.createdAt) || !isDate(draft.updatedAt)
    || Date.parse(draft.updatedAt) < Date.parse(draft.createdAt)
    || draftKey(userId, draft.id) !== key) {
    throw new Error('Invalid stored draft.')
  }
  return {
    id: draft.id, userId, type: draft.type,
    formData: sanitizeForm(draft.type, draft.formData),
    createdAt: draft.createdAt, updatedAt: draft.updatedAt,
  }
}

export function listDrafts(userId, storage = localStorage) {
  const prefix = userPrefix(userId)
  const drafts = []
  let invalidCount = 0
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index)
    if (!key?.startsWith(prefix)) continue
    const raw = storage.getItem(key)
    try {
      drafts.push(parseDraft(raw, userId, key))
    } catch {
      invalidCount += 1
    }
  }
  drafts.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  return { drafts, invalidCount }
}

export function getDraft(userId, id, type, storage = localStorage) {
  const key = draftKey(userId, id)
  const raw = storage.getItem(key)
  if (raw === null) throw new Error('Draft not found for this account.')
  const draft = parseDraft(raw, userId, key)
  if (draft.type !== type) throw new Error('This draft belongs to a different editor.')
  return draft
}

export function saveDraft(userId, type, formData, id = null, storage = localStorage) {
  userPrefix(userId)
  const data = sanitizeForm(type, formData)
  // An update must already exist. Never resurrect a deleted draft or take over another user's ID.
  const previous = id === null ? null : getDraft(userId, id, type, storage)
  const now = new Date().toISOString()
  const draft = {
    id: previous?.id ?? crypto.randomUUID(), userId, type, formData: data,
    createdAt: previous?.createdAt ?? now, updatedAt: now,
  }
  storage.setItem(draftKey(userId, draft.id), JSON.stringify(draft))
  return draft
}

export function deleteDraft(userId, id, storage = localStorage) {
  storage.removeItem(draftKey(userId, id))
}

export function deleteAccountDrafts(userId, storage = localStorage) {
  const prefix = userPrefix(userId)
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index))
  for (const key of keys) {
    if (key?.startsWith(prefix)) storage.removeItem(key)
  }
}
