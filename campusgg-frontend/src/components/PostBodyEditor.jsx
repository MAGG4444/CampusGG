import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Bold, Code, Ellipsis, Eye, EyeOff, Heading2, Italic, Link2, List,
  ListEnd, ListOrdered, PencilLine, Quote, Redo2, SquareCode, Strikethrough, Superscript,
  Table2, TableColumnsSplit, TableRowsSplit, Undo2,
} from 'lucide-react'
import { formatPostSelection, POST_BODY_LIMIT, safePostLink } from '../utils/postMarkdown.js'
import { readPostDocument, writePostDocument } from '../utils/postRichDocument.js'
import PostBody from './PostBody.jsx'
import RichPostInput from './RichPostInput.jsx'

const mainTools = [
  ['bold', 'Bold', Bold], ['italic', 'Italic', Italic], ['link', 'Insert link', Link2],
  ['heading', 'Heading', Heading2], ['bullets', 'Bulleted list', List], ['quote', 'Quote', Quote],
]
const extraTools = [
  ['strike', 'Strikethrough', Strikethrough], ['superscript', 'Superscript', Superscript],
  ['ordered', 'Numbered list', ListOrdered], ['spoiler', 'Spoiler', EyeOff],
  ['code', 'Inline code', Code], ['codeBlock', 'Code block', SquareCode], ['table', 'Table', Table2],
]
const shortcuts = { b: 'bold', i: 'italic', k: 'link' }
const toggleTools = new Set([...mainTools, ...extraTools].map(([action]) => action)
  .filter(action => action !== 'table' && action !== 'link'))
const historyTools = [['undo', 'Undo', Undo2], ['redo', 'Redo', Redo2]]
const tableTools = [
  ['tableRow', 'Add row below', TableRowsSplit],
  ['tableColumn', 'Add column to the right', TableColumnsSplit],
  ['afterTable', 'Continue below table', ListEnd],
]
const editorModes = [['rich', 'Rich text', PencilLine], ['markdown', 'Markdown', Code], ['preview', 'Preview', Eye]]

export default function PostBodyEditor({ value, onChange, error, disabled = false, contentFormat = 'markdown' }) {
  const [editingMode, setEditingMode] = useState('rich')
  const [preview, setPreview] = useState(false)
  const mode = preview ? 'preview' : editingMode
  const [activeTools, setActiveTools] = useState([])
  const [more, setMore] = useState(false)
  const [link, setLink] = useState(null)
  const [notice, setNotice] = useState('')
  const inputRef = useRef(null)
  const richRef = useRef(null)
  const linkInputRef = useRef(null)
  const pendingSelection = useRef(null)
  const linkSelection = useRef(null)
  const editingLink = link !== null
  const updatingLink = mode === 'rich' && activeTools.includes('link')
  const source = useMemo(() => {
    if (mode === 'markdown' && contentFormat === 'plain') {
      return writePostDocument(readPostDocument(value, 'plain'))
    }
    return value
  }, [value, contentFormat, mode])

  useLayoutEffect(() => {
    if (editingLink) linkInputRef.current?.focus()
  }, [editingLink])

  useLayoutEffect(() => {
    if (!pendingSelection.current || !inputRef.current) return
    const { start, end } = pendingSelection.current
    pendingSelection.current = null
    inputRef.current.focus()
    inputRef.current.setSelectionRange(start, end)
  }, [value])

  function applySourceTool(action, range, href) {
    const change = formatPostSelection(source, range.start, range.end, action, href)
    if (!change) return
    if (change.value.length > POST_BODY_LIMIT) {
      setNotice('This change would exceed the 10,000-character limit.')
      return
    }
    setNotice('')
    setLink(null)
    pendingSelection.current = change
    onChange(change.value, 'markdown')
  }

  function selectTool(action) {
    if (disabled) return
    setNotice('')
    if (mode === 'rich') {
      if (action === 'link') setLink(richRef.current?.selectedLink() || '')
      else richRef.current?.run(action)
      return
    }
    const input = inputRef.current
    if (!input) return
    const range = { start: input.selectionStart, end: input.selectionEnd }
    if (action === 'link') {
      linkSelection.current = range
      setLink(safePostLink(source.slice(range.start, range.end)))
    } else {
      applySourceTool(action, range)
    }
  }

  function addLink() {
    if (!safePostLink(link)) {
      setNotice('Enter an http or https URL.')
      linkInputRef.current?.focus()
      return
    }
    if (mode === 'rich') {
      setLink(null)
      setNotice('')
      richRef.current?.run('link', link)
    } else {
      applySourceTool('link', linkSelection.current, link)
    }
  }

  function cancelLink() {
    setLink(null)
    setNotice('')
    if (mode === 'rich') richRef.current?.focus()
    else inputRef.current?.focus()
  }

  function toolButton([action, label, Icon]) {
    const isHistory = action === 'undo' || action === 'redo'
    return (
      <button key={action} type="button" className="post-format-button" aria-label={label} title={label}
        aria-pressed={mode === 'rich' && toggleTools.has(action) ? activeTools.includes(action) : undefined}
        disabled={disabled || (isHistory && !activeTools.includes(action))}
        onMouseDown={event => event.preventDefault()} onClick={() => selectTool(action)}>
        <Icon size={16} aria-hidden="true" />
      </button>
    )
  }

  function switchMode(nextMode) {
    setLink(null)
    setNotice('')
    setPreview(nextMode === 'preview')
    if (nextMode !== 'preview') setEditingMode(nextMode)
  }

  return (
    <div className="post-body-editor">
      <div className="post-body-editor-heading">
        <label id="post-body-label" className="create-label" htmlFor="post-content">Body</label>
        <div className="post-body-modes" role="group" aria-label="Editor mode">
          {editorModes.map(([id, label, Icon]) => <button key={id} type="button" aria-pressed={mode === id} onClick={() => switchMode(id)}>
            <Icon size={14} aria-hidden="true" /> {label}
          </button>)}
        </div>
      </div>
      {preview && (
        <div className="post-body-preview" aria-label="Post preview">
          {value.trim() ? <PostBody content={value} contentFormat={contentFormat} /> : <p className="post-body-preview-empty">Nothing to preview yet.</p>}
        </div>
      )}
      <div hidden={preview}>
          <div className="post-format-tools" role="group" aria-label="Text formatting" data-expanded={more}>
            {mainTools.map(toolButton)}
            <button type="button" className="post-format-button" aria-label="More formatting" title="More formatting"
              disabled={disabled} aria-expanded={more} onClick={() => setMore(!more)}>
              <Ellipsis size={18} aria-hidden="true" />
            </button>
            {more && extraTools.map(toolButton)}
            {mode === 'rich' && activeTools.includes('table') && (
              <div className="post-table-tools" role="group" aria-label="Table editing">{tableTools.map(toolButton)}</div>
            )}
            {mode === 'rich' && <div className="post-format-history" role="group" aria-label="Edit history">{historyTools.map(toolButton)}</div>}
          </div>
          {editingLink && (
            <div className="post-body-link-entry" role="group" aria-label="Insert link">
              <input ref={linkInputRef} type="text" inputMode="url" aria-label="Link URL" placeholder="https://example.com" value={link} disabled={disabled}
                onChange={event => { setLink(event.target.value); setNotice('') }}
                onKeyDown={event => {
                  if (event.key === 'Enter') { event.preventDefault(); addLink() }
                  if (event.key === 'Escape') { event.preventDefault(); cancelLink() }
                }} />
              <button type="button" onClick={addLink} disabled={disabled}>{updatingLink ? 'Update' : 'Insert'}</button>
              {updatingLink && (
                <button type="button" disabled={disabled} onClick={() => {
                  setLink(null)
                  setNotice('')
                  richRef.current?.run('unlink')
                }}>Unlink</button>
              )}
              <button type="button" onClick={cancelLink} disabled={disabled}>Cancel</button>
            </div>
          )}
          {editingMode === 'rich' ? <RichPostInput ref={richRef} value={value} contentFormat={contentFormat}
            onChange={onChange} error={error} disabled={disabled} onActiveChange={setActiveTools} onNotice={setNotice}
            onRequestLink={() => selectTool('link')}
            onUnsupported={() => {
              setEditingMode('markdown')
              setNotice('This body uses formatting that can be edited in Markdown mode.')
            }} /> : <textarea id="post-content" ref={inputRef} className="create-post-content-input" value={source}
            placeholder="Write your post..." maxLength={POST_BODY_LIMIT} disabled={disabled}
            aria-invalid={Boolean(error)} aria-describedby={error ? 'post-content-error' : undefined}
            onChange={event => { setNotice(''); setLink(null); onChange(event.target.value, 'markdown') }}
            onKeyDown={event => {
              if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.nativeEvent.isComposing) return
              const action = shortcuts[event.key.toLowerCase()]
              if (typeof action === 'string') { event.preventDefault(); selectTool(action) }
            }} />}
      </div>
      {notice && <p className="field-error" role="alert">{notice}</p>}
      {error && <div id="post-content-error" className="field-error" role="alert">{error}</div>}
    </div>
  )
}
