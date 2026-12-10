import { Schema } from 'prosemirror-model'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkStringify from 'remark-stringify'
import remarkDirective from 'remark-directive'
import remarkGfm from 'remark-gfm'
import { postBodyImageId, postImageBlock, safePostLink } from './postMarkdown.js'

const markdown = unified().use(remarkParse).use(remarkGfm, { tablePipeAlign: false })
  .use(remarkDirective).use(remarkStringify, { bullet: '-', fences: true })

function element(tag, ...aliases) {
  return { parseDOM: [tag, ...aliases].map(name => ({ tag: name })), toDOM: () => [tag, 0] }
}

function tableCell(tag) {
  return {
    content: 'paragraph', isolating: true, attrs: { align: { default: null } },
    parseDOM: [{ tag, getAttrs: cell => ({ align: /^(left|center|right)$/.test(cell.align) ? cell.align : null }) }],
    toDOM: node => [tag, node.attrs.align ? { align: node.attrs.align } : {}, 0],
  }
}

export const postRichSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'inline*', ...element('p') },
    image: {
      group: 'block', atom: true, attrs: { id: {}, alt: { default: '' } },
      parseDOM: [{ tag: 'figure[data-post-image]', getAttrs: figure => {
        const id = postBodyImageId(figure.getAttribute('data-post-image'))
        return id ? { id, alt: figure.textContent } : false
      } }],
      toDOM: node => ['figure', { 'data-post-image': `/forum/media/${node.attrs.id}` }, node.attrs.alt],
    },
    text: { group: 'inline' },
    heading: {
      group: 'block', content: 'inline*', defining: true, attrs: { level: { default: 2 } },
      parseDOM: [1, 2, 3, 4, 5, 6].map(level => ({ tag: `h${level}`, attrs: { level } })),
      toDOM: node => [`h${node.attrs.level}`, 0],
    },
    blockquote: { group: 'block', content: 'block+', defining: true, ...element('blockquote') },
    bullet_list: { group: 'block', content: 'list_item+', attrs: { spread: { default: false } }, ...element('ul') },
    ordered_list: {
      group: 'block', content: 'list_item+', attrs: { order: { default: 1 }, spread: { default: false } },
      parseDOM: [{ tag: 'ol', getAttrs: node => ({ order: node.start }) }],
      toDOM: node => ['ol', node.attrs.order === 1 ? {} : { start: node.attrs.order }, 0],
    },
    list_item: { content: 'paragraph block*', defining: true, attrs: { spread: { default: false } }, ...element('li') },
    code_block: {
      group: 'block', content: 'text*', marks: '', code: true, defining: true,
      attrs: { lang: { default: null }, meta: { default: null } },
      parseDOM: [{ tag: 'pre', preserveWhitespace: 'full' }], toDOM: () => ['pre', ['code', 0]],
    },
    hard_break: { inline: true, group: 'inline', selectable: false, parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
    horizontal_rule: { group: 'block', parseDOM: [{ tag: 'hr' }], toDOM: () => ['hr'] },
    table: {
      group: 'block', content: 'table_row+', isolating: true,
      parseDOM: [{ tag: 'table' }], toDOM: () => ['table', ['tbody', 0]],
    },
    table_row: { content: '(table_header | table_cell)+', ...element('tr') },
    table_header: tableCell('th'),
    table_cell: tableCell('td'),
  },
  marks: {
    link: {
      attrs: { href: {}, title: { default: null } }, inclusive: false,
      parseDOM: [{ tag: 'a[href]', getAttrs: node => {
        const href = safePostLink(node.getAttribute('href'))
        return href ? { href, title: node.getAttribute('title') } : false
      } }],
      toDOM: mark => ['a', { href: safePostLink(mark.attrs.href), title: mark.attrs.title }, 0],
    },
    strong: {
      toDOM: () => ['strong', 0],
      parseDOM: [{ tag: 'strong' }, { tag: 'b', getAttrs: node => node.style.fontWeight === 'normal' ? false : null },
        { style: 'font-weight', getAttrs: value => /^(bold(er)?|[6-9]00)$/.test(value) ? null : false }],
    },
    em: {
      toDOM: () => ['em', 0],
      parseDOM: [{ tag: 'em' }, { tag: 'i' }, { style: 'font-style=italic' }],
    },
    strike: {
      toDOM: () => ['s', 0],
      parseDOM: [{ tag: 's' }, { tag: 'del' }, { tag: 'strike' },
        { style: 'text-decoration', getAttrs: value => value.includes('line-through') ? null : false }],
    },
    superscript: element('sup'),
    spoiler: { parseDOM: [{ tag: 'span[data-spoiler]' }], toDOM: () => ['span', { 'data-spoiler': '' }, 0] },
    code: { ...element('code'), code: true },
  },
})

const { nodes, marks } = postRichSchema
const inlineMarks = { strong: marks.strong, emphasis: marks.em, delete: marks.strike }

class UnsupportedMarkdown extends Error {}

function readInline(node, active = []) {
  if (node.type === 'text') return node.value ? [postRichSchema.text(node.value, active)] : []
  if (node.type === 'break') return [nodes.hard_break.create(null, null, active)]
  if (node.type === 'inlineCode') return [postRichSchema.text(node.value, marks.code.create().addToSet(active))]
  let mark = inlineMarks[node.type]?.create()
  if (node.type === 'link' && safePostLink(node.url)) mark = marks.link.create({ href: node.url, title: node.title })
  if (node.type === 'link' && node.url.startsWith('mailto:')) {
    const address = node.url.slice(7)
    const sourceLength = node.position && node.position.end.offset - node.position.start.offset
    // GFM recognizes bare email even when its @ is escaped. The published view displays it as text.
    if (node.children[0]?.value === address && (!sourceLength || sourceLength <= address.length + 2)) {
      return [postRichSchema.text(address, active)]
    }
  }
  if (node.type === 'textDirective' && !Object.keys(node.attributes || {}).length) {
    if (node.name === 'sup') mark = marks.superscript.create()
    if (node.name === 'spoiler') mark = marks.spoiler.create()
  }
  if (!mark || !node.children.length || mark.isInSet(active)) throw new UnsupportedMarkdown()
  return node.children.flatMap(child => readInline(child, mark.addToSet(active)))
}

function inlines(node) {
  return node.children.flatMap(child => readInline(child))
}

function readBlock(node) {
  switch (node.type) {
    case 'paragraph': {
      const image = postImageBlock(node)
      if (image) return nodes.image.create(image)
      const content = inlines(node)
      if (content.at(-1)?.text === ' ' && (content.length === 1 || content.at(-2).type === nodes.hard_break)) {
        content.pop()
      }
      return nodes.paragraph.create(null, content)
    }
    case 'heading': return nodes.heading.create({ level: node.depth }, inlines(node))
    case 'thematicBreak': return nodes.horizontal_rule.create()
    case 'code': return nodes.code_block.create({ lang: node.lang, meta: node.meta },
      node.value ? postRichSchema.text(node.value) : null)
    case 'blockquote': return nodes.blockquote.createAndFill(null, node.children.map(readBlock))
    case 'list': {
      const type = node.ordered ? nodes.ordered_list : nodes.bullet_list
      return type.createChecked({ order: node.start ?? 1, spread: node.spread ?? false }, node.children.map(readBlock))
    }
    case 'listItem': {
      if (node.checked != null) throw new UnsupportedMarkdown()
      const blocks = node.children.map(readBlock)
      return nodes.list_item.createChecked({ spread: node.spread ?? false }, blocks.length ? blocks : nodes.paragraph.create())
    }
    case 'table': return nodes.table.create(null, node.children.map((row, index) => {
      const cell = index === 0 ? nodes.table_header : nodes.table_cell
      return nodes.table_row.create(null, row.children.map((item, column) =>
        cell.create({ align: node.align?.[column] ?? null }, nodes.paragraph.create(null, inlines(item)))))
    }))
    default: throw new UnsupportedMarkdown()
  }
}

function plainParagraph(text) {
  const content = []
  for (const [index, line] of text.split('\n').entries()) {
    if (index) content.push(nodes.hard_break.create())
    if (line) content.push(postRichSchema.text(line))
  }
  return nodes.paragraph.create(null, content)
}

export function readPostBodyImageIds(value, contentFormat = 'markdown') {
  if (contentFormat !== 'markdown' || !value?.includes('/forum/media/')) return []
  const ids = new Set()
  function visit(node) {
    const image = postImageBlock(node)
    if (image) ids.add(image.id)
    else if (!node.type.endsWith('Directive')) node.children?.forEach(visit)
  }
  visit(markdown.parse(value))
  return [...ids]
}

// Unsupported source stays available in the Markdown editor without a lossy import.
export function readPostDocument(value, contentFormat = 'markdown') {
  if (contentFormat === 'plain') {
    return nodes.doc.create(null, value.replace(/\r\n?/g, '\n').split('\n\n').map(plainParagraph))
  }
  try {
    const blocks = markdown.parse(value).children.map(readBlock)
    return nodes.doc.createChecked(null, blocks.length ? blocks : nodes.paragraph.create())
  } catch (error) {
    if (error instanceof UnsupportedMarkdown || error instanceof RangeError) return null
    throw error
  }
}

function markContainer(mark) {
  switch (mark.type) {
    case marks.em: return { type: 'emphasis', children: [] }
    case marks.strong: return { type: 'strong', children: [] }
    case marks.strike: return { type: 'delete', children: [] }
    case marks.link: return { type: 'link', url: mark.attrs.href, title: mark.attrs.title, children: [] }
    case marks.superscript: return { type: 'textDirective', name: 'sup', children: [] }
    case marks.spoiler: return { type: 'textDirective', name: 'spoiler', children: [] }
    default: throw new RangeError(`Unknown post mark: ${mark.type.name}`)
  }
}

// Keep common marks open across runs, for example one link containing both bold and plain text.
function writeInline(parent) {
  const children = []
  const stack = []
  parent.forEach(node => {
    const wrappers = node.marks.filter(mark => mark.type !== marks.code)
    let depth = 0
    while (depth < stack.length && depth < wrappers.length && stack[depth].mark.eq(wrappers[depth])) depth++
    stack.length = depth
    let container = depth ? stack[depth - 1].node.children : children
    for (const mark of wrappers.slice(depth)) {
      const wrapper = markContainer(mark)
      container.push(wrapper)
      stack.push({ mark, node: wrapper })
      container = wrapper.children
    }
    if (node.type === nodes.hard_break) container.push({ type: 'break' })
    else container.push({ type: marks.code.isInSet(node.marks) ? 'inlineCode' : 'text', value: node.text })
  })
  return children
}

function writeBlock(node) {
  switch (node.type) {
    case nodes.doc: return { type: 'root', children: node.children.map(writeBlock) }
    case nodes.image: return { type: 'paragraph', children: [
      { type: 'image', url: `/forum/media/${node.attrs.id}`, alt: node.attrs.alt },
    ] }
    case nodes.paragraph: {
      const children = writeInline(node)
      // A space entity gives Markdown a line after a trailing break and keeps blank paragraphs visible.
      if (!children.length || children.at(-1).type === 'break') children.push({ type: 'text', value: ' ' })
      return { type: 'paragraph', children }
    }
    case nodes.heading: return { type: 'heading', depth: node.attrs.level, children: writeInline(node) }
    case nodes.horizontal_rule: return { type: 'thematicBreak' }
    case nodes.code_block: return { type: 'code', ...node.attrs, value: node.textContent }
    case nodes.blockquote: return { type: 'blockquote', children: node.children.map(writeBlock) }
    case nodes.bullet_list:
    case nodes.ordered_list: return { type: 'list', ordered: node.type === nodes.ordered_list,
      start: node.attrs.order, spread: node.attrs.spread, children: node.children.map(writeBlock) }
    case nodes.list_item: return { type: 'listItem', spread: node.attrs.spread, children: node.children.map(writeBlock) }
    case nodes.table: {
      const align = node.firstChild.children.map(cell => cell.attrs.align)
      return { type: 'table', align, children: node.children.map(writeBlock) }
    }
    case nodes.table_row: return { type: 'tableRow', children: node.children.map(writeBlock) }
    case nodes.table_header:
    case nodes.table_cell: return { type: 'tableCell', children: writeInline(node.firstChild) }
    default: throw new RangeError(`Unknown post block: ${node.type.name}`)
  }
}

export function writePostDocument(doc) {
  if (doc.children.every(node => node.type === nodes.paragraph && !node.textContent.trim())) return ''
  return markdown.stringify(writeBlock(doc)).replace(/\n$/, '')
}
