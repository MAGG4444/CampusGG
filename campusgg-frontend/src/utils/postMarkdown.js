export const POST_BODY_LIMIT = 10000

export function postBodyImageId(url) {
  if (!url?.startsWith('/forum/media/')) return
  return /^\/forum\/media\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.exec(url)?.[1].toLowerCase()
}

export function postImageBlock(node) {
  if (node.type !== 'paragraph' || node.children.length !== 1) return null
  const image = node.children[0]
  if (image.type !== 'image' || image.title != null) return null
  const id = postBodyImageId(image.url)
  return id ? { id, alt: image.alt || '' } : null
}

export function safePostLink(value) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value.trim())) return ''
  try {
    const url = new URL(value.trim())
    return url.username || url.password ? '' : url.href
  } catch {
    return ''
  }
}

const inlineStyles = {
  bold: ['**', '**', 'bold text'],
  italic: ['*', '*', 'italic text'],
  strike: ['~~', '~~', 'text'],
  superscript: [':sup[', ']', 'text'],
  spoiler: [':spoiler[', ']', 'spoiler'],
}

const linePrefixes = {
  heading: () => '## ',
  quote: () => '> ',
  bullets: () => '- ',
  ordered: index => `${index + 1}. `,
}

function backticks(text, minimum) {
  return '`'.repeat(Math.max(minimum, ...(text.match(/`+/g) || []).map(run => run.length + 1)))
}

export function formatPostSelection(value, start, end, action, href = '') {
  const selection = value.slice(start, end)
  let before = value.slice(0, start)
  let after = value.slice(end)
  let text = selection
  let prefix = ''
  let suffix

  if (Object.hasOwn(inlineStyles, action)) {
    const [opening, closing, placeholder] = inlineStyles[action]
    prefix = opening
    suffix = closing
    text ||= placeholder
  } else if (Object.hasOwn(linePrefixes, action)) {
    const lineStart = before.lastIndexOf('\n') + 1
    const lineEnd = selection.endsWith('\n') ? 0 : after.indexOf('\n')
    const following = lineEnd < 0 ? after.length : lineEnd
    text = before.slice(lineStart) + selection + after.slice(0, following)
    before = before.slice(0, lineStart)
    after = after.slice(following)
    const trailing = text.endsWith('\n') ? '\n' : ''
    text = (text.replace(/\n$/, '') || 'Text').split('\n')
      .map((line, index) => linePrefixes[action](index) + line).join('\n')
    suffix = trailing
  } else if (action === 'link') {
    const url = safePostLink(href)
    if (!url) return null
    prefix = '['
    text = (selection || url).replace(/[\\[\]]/g, '\\$&')
    suffix = `](<${url}>)`
  } else if (action === 'code') {
    text ||= 'code'
    const fence = backticks(text, 1)
    const pad = /^[` ]|[` ]$/.test(text) ? ' ' : ''
    prefix = fence + pad
    suffix = pad + fence
  } else if (action === 'codeBlock' || action === 'table') {
    const lead = before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : ''
    const trail = after && !after.startsWith('\n\n') ? (after.startsWith('\n') ? '\n' : '\n\n') : ''
    if (action === 'codeBlock') {
      text ||= 'code'
      const fence = backticks(text, 3)
      prefix = lead + fence + '\n'
      suffix = '\n' + fence + trail
    } else {
      prefix = lead + '| '
      text = (selection || 'Game').replace(/\r?\n/g, ' ').replace(/\|/g, '\\|')
      suffix = ' | Notes |\n| --- | --- |\n| Game name | Details |' + trail
    }
  } else {
    return null
  }

  const inserted = before + prefix
  return { value: inserted + text + suffix + after, start: inserted.length, end: inserted.length + text.length }
}
