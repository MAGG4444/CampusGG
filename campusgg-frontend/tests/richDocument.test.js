import test from 'node:test'
import assert from 'node:assert/strict'
import { postRichSchema, readPostDocument, writePostDocument } from '../src/utils/postRichDocument.js'

test('formatted blocks, mixed inline marks and aligned tables survive visual editing', () => {
  const source = [
    '## Raid notes', '> **Front line** with *support*, ~~retired~~ and `code`.',
    '7. [**Map** guide](https://example.org/map "Map")\n   - :spoiler[North path] and :sup[2]\n8. Back up',
    '| Game | Notes |\n| :--- | ---: |\n| A | `1\\|2` |',
    '```js example\nconst gold = 2\n```',
  ].join('\n\n')
  const doc = readPostDocument(source)
  assert.deepEqual(doc.children.map(node => node.type.name), ['heading', 'blockquote', 'ordered_list', 'table', 'code_block'])
  assert.equal(doc.child(2).attrs.order, 7)
  assert.equal(doc.child(3).firstChild.lastChild.attrs.align, 'right')
  assert.deepEqual({ ...doc.lastChild.attrs }, { lang: 'js', meta: 'example' })
  assert.ok(readPostDocument(writePostDocument(doc)).eq(doc))
})

test('legacy plain text preserves visual line breaks and literal Markdown when promoted to rich text', () => {
  const source = '***Squad*** and :spoiler[spoilers] <b>literal</b>\n# Not a heading\n\nNext paragraph\n'
  const plain = readPostDocument(source, 'plain')
  assert.equal(plain.firstChild.firstChild.marks.length, 0)
  assert.ok(readPostDocument(writePostDocument(plain)).eq(plain))
  assert.equal(writePostDocument(readPostDocument('\n\n\n', 'plain')), '')
  const blanks = readPostDocument('\n\nFirst\n\n\n\nLast', 'plain')
  assert.ok(readPostDocument(writePostDocument(blanks)).eq(blanks))
  const contact = readPostDocument('Email player@example.org', 'plain')
  assert.ok(readPostDocument(writePostDocument(contact)).eq(contact))
  assert.ok(readPostDocument('Email player@example.org').eq(contact))
})

test('unsupported existing Markdown stays in source mode and unsafe links cannot enter from pasted HTML', () => {
  for (const source of [
    '- [x] Training', '![Map](/map.png)', '[map][route]\n\n[route]: https://example.org',
    '[Open](javascript:alert)', '# Notes\n\n<details>More</details>',
    ':spoiler[hint]{id=secret}', ':spoiler[]', '[Mail](mailto:player@example.org)', 'Footnote[^n]\n\n[^n]: older note',
  ]) {
    assert.equal(readPostDocument(source), null, source)
  }
  const readLink = postRichSchema.marks.link.spec.parseDOM[0].getAttrs
  const element = href => ({ getAttribute: name => name === 'href' ? href : null })
  assert.equal(readLink(element('javascript:alert')), false)
  assert.equal(readLink(element('https://user:password@example.com')), false)
  assert.equal(readLink(element('https://example.org/team')).href, 'https://example.org/team')
})
