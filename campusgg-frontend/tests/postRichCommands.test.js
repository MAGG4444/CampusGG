import assert from 'node:assert/strict'
import test from 'node:test'
import { EditorState, TextSelection } from 'prosemirror-state'
import { postEditorKeymap, postFormatCommand } from '../src/utils/postRichCommands.js'
import { readPostDocument, writePostDocument } from '../src/utils/postRichDocument.js'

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
