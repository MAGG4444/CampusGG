import assert from 'node:assert/strict'
import test from 'node:test'
import { EditorState, TextSelection } from 'prosemirror-state'
import { history, redo, undo } from 'prosemirror-history'
import { postEditorKeymap, postFormatCommand, postImageTransaction } from '../src/utils/postRichCommands.js'
import { readPostDocument, writePostDocument } from '../src/utils/postRichDocument.js'

test('body image insertion keeps marked text on both sides and can be undone and redone', () => {
  const doc = readPostDocument('Meet **before sunset**.')
  let state = EditorState.create({ doc, plugins: [history()], selection: TextSelection.create(doc, 6, 12) })
  const dispatch = tr => { state = state.apply(tr) }
  const id = '01234567-89ab-4cde-8123-456789abcdef'
  dispatch(postImageTransaction(state, id, 'At sunset'))
  assert.deepEqual(state.doc.children.map(node => node.type.name), ['paragraph', 'image', 'paragraph'])
  assert.equal(state.doc.firstChild.textContent, 'Meet before')
  assert.equal(state.doc.lastChild.textContent, ' sunset.')
  assert.deepEqual(readPostDocument(writePostDocument(state.doc)).toJSON(), state.doc.toJSON())
  assert.equal(undo(state, dispatch), true)
  assert.deepEqual(state.doc.toJSON(), doc.toJSON())
  assert.equal(redo(state, dispatch), true)
  assert.equal(state.doc.child(1).attrs.id, id)
})

test('inserting a table inside a marked paragraph places typing and Tab in the new header cells', () => {
  const doc = readPostDocument('Play **tonight**.')
  const split = doc.firstChild.textContent.indexOf('.') + 1
  let state = EditorState.create({ doc, selection: TextSelection.create(doc, split) })
  const dispatch = transaction => { state = state.apply(transaction) }
  const view = { get state() { return state }, dispatch }
  const command = name => assert.equal(postFormatCommand(state, name)(state, dispatch, view), true)
  command('table')
  dispatch(state.tr.insertText('Maps'))
  const keys = postEditorKeymap(() => {})
  assert.equal(keys.props.handleKeyDown(view, { key: 'Tab', keyCode: 9 }), true)
  dispatch(state.tr.insertText('Start'))

  const header = state.doc.child(1).firstChild
  assert.deepEqual(header.children.map(cell => cell.textContent), ['Maps', 'Start'])
  assert.equal(state.doc.firstChild.textContent, 'Play tonight')
  assert.equal(state.doc.lastChild.textContent, '.')
  command('tableRow')
  command('tableColumn')
  dispatch(state.tr.insertText('Score'))
  assert.equal(state.doc.child(1).child(1).child(2).textContent, 'Score')
  command('afterTable')
  assert.equal(state.selection.$from.parent, state.doc.lastChild)
  assert.deepEqual(readPostDocument(writePostDocument(state.doc)).toJSON(), state.doc.toJSON())
})
