import { chainCommands, exitCode, setBlockType, toggleMark, wrapIn } from 'prosemirror-commands'
import { closeHistory, redo, redoDepth, undo, undoDepth } from 'prosemirror-history'
import { keymap } from 'prosemirror-keymap'
import { liftListItem, sinkListItem, splitListItemKeepMarks, wrapInList } from 'prosemirror-schema-list'
import { Selection, TextSelection } from 'prosemirror-state'
import { safePostLink } from './postMarkdown.js'
import { postRichSchema as schema } from './postRichDocument.js'

const markTools = {
  bold: 'strong', italic: 'em', strike: 'strike', superscript: 'superscript',
  spoiler: 'spoiler', code: 'code', link: 'link',
}
const blockTools = { heading: 'heading', quote: 'blockquote', bullets: 'bullet_list', ordered: 'ordered_list', codeBlock: 'code_block', table: 'table' }

function ancestorDepth($position, types) {
  for (let depth = $position.depth; depth > 0; depth--) {
    if (types.includes($position.node(depth).type.name)) return depth
  }
  return 0
}

export function activePostTools(state) {
  const { doc, selection, storedMarks } = state
  const { from, to, empty, $from } = selection
  const active = []
  for (const [tool, name] of Object.entries(markTools)) {
    const mark = schema.marks[name]
    const marked = empty ? mark.isInSet(storedMarks ?? $from.marks()) : doc.rangeHasMark(from, to, mark)
    if (marked || (tool === 'link' && empty && linkAtCursor(state))) active.push(tool)
  }
  for (const [tool, name] of Object.entries(blockTools)) {
    if (ancestorDepth($from, [name])) active.push(tool)
  }
  if (undoDepth(state)) active.push('undo')
  if (redoDepth(state)) active.push('redo')
  return active
}

function toggleList(type) {
  return (state, dispatch) => {
    const { $from, $to } = state.selection
    const depth = ancestorDepth($from, ['bullet_list', 'ordered_list'])
    if (!depth || $from.sharedDepth($to.pos) < depth) return wrapInList(type)(state, dispatch)
    if ($from.node(depth).type === type) return liftListItem(schema.nodes.list_item)(state, dispatch)
    dispatch(state.tr.setNodeMarkup($from.before(depth), type, { spread: $from.node(depth).attrs.spread }).scrollIntoView())
    return true
  }
}

function toggleQuote(state, dispatch) {
  const { $from, $to } = state.selection
  const range = $from.blockRange($to, block => block.type === schema.nodes.blockquote)
  if (!range) return wrapIn(schema.nodes.blockquote)(state, dispatch)
  dispatch(state.tr.lift(range, range.depth - 1).scrollIntoView())
  return true
}

function linkAtCursor(state) {
  const { $from } = state.selection
  const parent = $from.parent
  const link = schema.marks.link
  let child = parent.childAfter($from.parentOffset)
  if (!child.node || !link.isInSet(child.node.marks)) child = parent.childBefore($from.parentOffset)
  const mark = child.node && link.isInSet(child.node.marks)
  if (!mark) return null

  let from = $from.start() + child.offset
  let to = from + child.node.nodeSize
  for (let i = child.index - 1; i >= 0 && mark.isInSet(parent.child(i).marks); i--) from -= parent.child(i).nodeSize
  for (let i = child.index + 1; i < parent.childCount && mark.isInSet(parent.child(i).marks); i++) to += parent.child(i).nodeSize
  return { from, to, mark }
}

export function selectedPostLink(state) {
  const { from, to } = state.selection
  const existing = linkAtCursor(state)
  if (existing && from >= existing.from && to <= existing.to) return existing.mark.attrs.href
  return safePostLink(state.doc.textBetween(from, to))
}

function updateLink(href) {
  return (state, dispatch) => {
    const url = safePostLink(href)
    if (!url || (state.selection.empty && !state.selection.$from.parent.type.allowsMarkType(schema.marks.link))) return false
    const { from, to, empty } = state.selection
    const existing = linkAtCursor(state)
    const title = existing && to <= existing.to && from >= existing.from ? existing.mark.attrs.title : null
    const mark = schema.marks.link.create({ href: url, title })
    const tr = state.tr
    if (empty && !existing) {
      tr.replaceSelectionWith(schema.text(url, [mark]), false)
    } else {
      tr.addMark(empty ? existing.from : from, empty ? existing.to : to, mark)
    }
    dispatch(tr.scrollIntoView())
    return true
  }
}

function removeLink(state, dispatch) {
  const range = state.selection.empty ? linkAtCursor(state) : state.selection
  if (!range || !state.doc.rangeHasMark(range.from, range.to, schema.marks.link)) return false
  dispatch(state.tr.removeMark(range.from, range.to, schema.marks.link).scrollIntoView())
  return true
}

function emptyTableRow(cellType, columns) {
  const cells = Array.from({ length: columns }, () => cellType.createAndFill())
  return schema.nodes.table_row.create(null, cells)
}

export function postImageTransaction(state, id, alt) {
  const { $to } = state.selection
  if (ancestorDepth($to, ['code_block', 'table'])) return null
  const tr = closeHistory(state.tr)
  if (!state.selection.empty) tr.setSelection(Selection.near($to))
  tr.replaceSelectionWith(schema.nodes.image.create({ id, alt }), false)
  if (!tr.docChanged) return null
  if (tr.doc.lastChild.type === schema.nodes.image && tr.doc.lastChild.attrs.id === id) {
    tr.insert(tr.doc.content.size, schema.nodes.paragraph.create())
    tr.setSelection(Selection.atEnd(tr.doc))
  }
  return tr
}

function insertTable(state, dispatch) {
  if (ancestorDepth(state.selection.$from, ['table'])) return false
  const { table, table_header, table_cell } = schema.nodes
  const grid = table.create(null, [emptyTableRow(table_header, 2), emptyTableRow(table_cell, 2)])
  const tr = state.tr.replaceSelectionWith(grid, false)
  let tableStart
  tr.mapping.maps.at(-1)?.forEach((_oldStart, _oldEnd, start, end) => {
    tr.doc.nodesBetween(start, end, (node, pos) => {
      if (node.type !== table) return true
      if (pos >= start) tableStart = pos
      return false
    })
  })
  if (tableStart === undefined) return false
  tr.setSelection(TextSelection.near(tr.doc.resolve(tableStart + 1)))
  dispatch(tr.scrollIntoView())
  return true
}

function cellOffset(row, column) {
  return row.children.slice(0, column).reduce((size, cell) => size + cell.nodeSize, 0)
}

function insertTableRow(state, dispatch) {
  const { $from } = state.selection
  const depth = ancestorDepth($from, ['table'])
  if (!depth || $from.depth < depth + 2) return false
  const header = $from.node(depth).firstChild
  const cells = header.children.map(cell => schema.nodes.table_cell.createAndFill({ align: cell.attrs.align }))
  const row = schema.nodes.table_row.create(null, cells)
  const column = Math.min($from.index(depth + 1), row.childCount - 1)
  const start = $from.after(depth + 1)
  const tr = state.tr.insert(start, row)
  dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(start + 2 + cellOffset(row, column)))).scrollIntoView())
  return true
}

function insertTableColumn(state, dispatch) {
  const { $from } = state.selection
  const depth = ancestorDepth($from, ['table'])
  if (!depth || $from.depth < depth + 2) return false
  const column = $from.index(depth + 1) + 1
  const currentRow = $from.index(depth)
  const start = $from.start(depth)
  const tr = state.tr
  let focus
  $from.node(depth).forEach((row, offset, index) => {
    const position = tr.mapping.map(start + offset + 1 + cellOffset(row, column))
    const type = index === 0 ? schema.nodes.table_header : schema.nodes.table_cell
    tr.insert(position, type.createAndFill())
    if (index === currentRow) focus = position + 1
  })
  dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(focus))).scrollIntoView())
  return true
}

function moveTableCell(direction, extend = false) {
  return (state, dispatch) => {
    const { $from } = state.selection
    const depth = ancestorDepth($from, ['table'])
    if (!depth) return false
    const table = $from.node(depth)
    const start = $from.start(depth)
    const cells = []
    table.forEach((row, rowOffset) => row.forEach((_cell, offset) => cells.push(start + rowOffset + offset + 2)))
    const cellDepth = ancestorDepth($from, ['table_cell', 'table_header'])
    if (!cellDepth) return false
    const index = cells.indexOf($from.start(cellDepth)) + direction
    if (index < 0) return false
    const tr = state.tr
    let next = cells[index]
    if (next === undefined) {
      if (!extend) return false
      const end = start + table.content.size
      tr.insert(end, emptyTableRow(schema.nodes.table_cell, table.lastChild.childCount))
      next = end + 2
    }
    dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(next))).scrollIntoView())
    return true
  }
}

function exitTable(state, dispatch) {
  const { $from } = state.selection
  const depth = ancestorDepth($from, ['table'])
  if (!depth) return false
  const end = $from.after(depth)
  const tr = state.tr
  if (!tr.doc.resolve(end).nodeAfter?.isTextblock) tr.insert(end, schema.nodes.paragraph.create())
  dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(end), 1)).scrollIntoView())
  return true
}

function insertBreak(state, dispatch) {
  if (!state.selection.$from.parent.inlineContent) return false
  if (ancestorDepth(state.selection.$from, ['table'])) return true
  const tr = state.tr
  if (state.selection.$from.parent.type === schema.nodes.code_block) tr.insertText('\n')
  else tr.replaceSelectionWith(schema.nodes.hard_break.create())
  dispatch(tr.scrollIntoView())
  return true
}

export function postEditorKeymap(requestLink) {
  const { list_item } = schema.nodes
  return keymap({
    'Mod-b': toggleMark(schema.marks.strong),
    'Mod-i': toggleMark(schema.marks.em),
    'Mod-k': () => { requestLink(); return true },
    'Mod-z': undo, 'Shift-Mod-z': redo, 'Mod-y': redo,
    Enter: chainCommands(moveTableCell(1, true), splitListItemKeepMarks(list_item)),
    Tab: chainCommands(moveTableCell(1), sinkListItem(list_item)),
    'Shift-Tab': chainCommands(moveTableCell(-1), liftListItem(list_item)),
    'Shift-Enter': chainCommands(moveTableCell(-1), insertBreak),
    'Mod-Enter': chainCommands(exitTable, exitCode),
  })
}

export function postFormatCommand(state, action, href) {
  const { $from } = state.selection
  if (action === 'link') return updateLink(href)
  if (Object.hasOwn(markTools, action)) return toggleMark(schema.marks[markTools[action]])
  switch (action) {
    case 'heading':
      return $from.parent.type === schema.nodes.heading ? setBlockType(schema.nodes.paragraph) : setBlockType(schema.nodes.heading, { level: 2 })
    case 'codeBlock':
      return setBlockType($from.parent.type === schema.nodes.code_block ? schema.nodes.paragraph : schema.nodes.code_block)
    case 'quote': return toggleQuote
    case 'unlink': return removeLink
    case 'bullets': return toggleList(schema.nodes.bullet_list)
    case 'ordered': return toggleList(schema.nodes.ordered_list)
    case 'table': return insertTable
    case 'tableRow': return insertTableRow
    case 'tableColumn': return insertTableColumn
    case 'afterTable': return exitTable
    case 'undo': return undo
    case 'redo': return redo
  }
}
