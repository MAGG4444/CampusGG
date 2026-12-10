import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Bold, Code, Ellipsis, Eye, EyeOff, Heading2, ImagePlus, Italic, Link2, List,
  ListEnd, ListOrdered, PencilLine, Quote, Redo2, SquareCode, Strikethrough, Superscript,
  Table2, TableColumnsSplit, TableRowsSplit, Undo2,
} from 'lucide-react'
import { formatPostSelection, POST_BODY_LIMIT, safePostLink } from '../utils/postMarkdown.js'
import { postRichSchema, readPostBodyImageIds, readPostDocument, writePostDocument } from '../utils/postRichDocument.js'
import { removePostMedia, uploadPostMedia } from '../api/forumMedia.js'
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

const imageTypes = ['image/jpeg', 'image/png', 'image/webp']

export default function PostBodyEditor({ value, onChange, error, disabled = false, contentFormat = 'markdown',
  media, imageSources, token, onImageUploaded, onUploading }) {
  const [editingMode, setEditingMode] = useState('rich')
  const [preview, setPreview] = useState(false)
  const mode = preview ? 'preview' : editingMode
  const [activeTools, setActiveTools] = useState([])
  const [more, setMore] = useState(false)
  const [link, setLink] = useState(null)
  const [notice, setNotice] = useState('')
  const inputRef = useRef(null)
  const richRef = useRef(null)
  const imageInput = useRef(null)
  const imageUpload = useRef(null)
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

  useLayoutEffect(() => () => {
    if (imageUpload.current) {
      imageUpload.current.abort()
      onUploading(false)
    }
  }, [onUploading])

  function changeBody(text, format) {
    if (onImageUploaded) onChange(text, format, readPostBodyImageIds(text, format))
    else onChange(text, format)
  }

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
    changeBody(change.value, 'markdown')
  }

  async function insertImage(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file || disabled || imageUpload.current || !onImageUploaded) return
    if (!imageTypes.includes(file.type) || !file.size || file.size > 8 * 1024 * 1024) {
      setNotice('Choose a JPEG, PNG or WebP image up to 8 MB.')
      return
    }
    const offset = inputRef.current?.selectionEnd ?? source.length
    const alt = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 160) || 'Post image'
    const controller = new AbortController()
    imageUpload.current = controller
    setNotice('')
    setLink(null)
    onUploading(true)
    let unclaimedId
    try {
      const { id } = await uploadPostMedia(file, token, controller.signal)
      unclaimedId = id
      if (controller.signal.aborted) return
      const register = () => {
        onImageUploaded(id, file)
        unclaimedId = null
      }
      if (mode === 'rich') {
        richRef.current?.insertImage(id, alt, register)
      } else {
        const { nodes } = postRichSchema
        const image = writePostDocument(nodes.doc.create(null, nodes.image.create({ id, alt })))
        const before = source.slice(0, offset)
        const after = source.slice(offset)
        const prefix = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
        const suffix = after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n'
        const value = before + prefix + image + suffix + after
        if (value.length > POST_BODY_LIMIT) {
          setNotice('This change would exceed the 10,000-character limit.')
          return
        }
        const ids = readPostBodyImageIds(value)
        if (!ids.includes(id)) {
          setNotice('Place the cursor in a paragraph to insert an image.')
          return
        }
        const caret = before.length + prefix.length + image.length + 2
        register()
        pendingSelection.current = { start: caret, end: caret }
        onChange(value, 'markdown', ids)
      }
    } catch (err) {
      if (!controller.signal.aborted) setNotice(err.message || 'Image upload failed. Try again.')
    } finally {
      if (unclaimedId) void removePostMedia(unclaimedId, token).catch(() => {})
      imageUpload.current = null
      if (!controller.signal.aborted) onUploading(false)
    }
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
          {editorModes.map(([id, label, Icon]) => <button key={id} type="button" disabled={disabled} aria-pressed={mode === id} onClick={() => switchMode(id)}>
            <Icon size={14} aria-hidden="true" /> {label}
          </button>)}
        </div>
      </div>
      {preview && (
        <div className="post-body-preview" aria-label="Post preview">
          {value.trim() ? <PostBody content={value} contentFormat={contentFormat} media={media} imageSources={imageSources} /> : <p className="post-body-preview-empty">Nothing to preview yet.</p>}
        </div>
      )}
      <div hidden={preview}>
          <div className="post-format-tools" role="group" aria-label="Text formatting" data-expanded={more}>
            {mainTools.map(toolButton)}
            {onImageUploaded && <>
              <input ref={imageInput} type="file" hidden accept={imageTypes.join(',')} aria-label="Body image file" onChange={insertImage} />
              <button type="button" className="post-format-button" aria-label="Insert image in body"
                title={media.length >= 4 ? 'Four attachments per post' : 'Insert image in body'}
                disabled={disabled || media.length >= 4} onMouseDown={event => event.preventDefault()}
                onClick={() => imageInput.current?.click()}><ImagePlus size={16} aria-hidden="true" /></button>
            </>}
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
            media={media} imageSources={imageSources} onChange={changeBody} error={error} disabled={disabled} onActiveChange={setActiveTools} onNotice={setNotice}
            onRequestLink={() => selectTool('link')}
            onUnsupported={() => {
              setEditingMode('markdown')
              setNotice('This body uses formatting that can be edited in Markdown mode.')
            }} /> : <textarea id="post-content" ref={inputRef} className="create-post-content-input" value={source}
            placeholder="Write your post..." maxLength={POST_BODY_LIMIT} disabled={disabled}
            aria-invalid={Boolean(error)} aria-describedby={error ? 'post-content-error' : undefined}
            onChange={event => { setNotice(''); setLink(null); changeBody(event.target.value, 'markdown') }}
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
