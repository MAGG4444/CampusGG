import { find } from 'linkifyjs'
import { memo } from 'react'
import { safePostLink } from '../../utils/postMarkdown.js'

export default memo(function MessageText({ text }) {
  // Treat full-width sentence punctuation as a boundary while preserving the original message.
  const searchable = text.replace(/[\u3001\u3002\uFF0C\uFF01\uFF1F\uFF1A\uFF1B]/gu, ' ')
  const parts = []
  let cursor = 0
  for (const link of find(searchable, 'url', { defaultProtocol: 'https' })) {
    // Keep hosts within app links such as steam:// in the original text.
    if (searchable.endsWith('://', link.start)) continue
    const href = safePostLink(link.href)
    if (!href) continue
    parts.push(text.slice(cursor, link.start))
    parts.push(<a key={link.start} href={href} target="_blank" rel="noopener noreferrer">{link.value}</a>)
    cursor = link.end
  }
  if (cursor === 0) return text
  parts.push(text.slice(cursor))
  return parts
})
