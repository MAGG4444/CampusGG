import { useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react'
import { baseKeymap } from 'prosemirror-commands'
import { history } from 'prosemirror-history'
import { keymap } from 'prosemirror-keymap'
import { EditorState } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import 'prosemirror-view/style/prosemirror.css'
import { POST_BODY_LIMIT } from '../utils/postMarkdown.js'
import { activePostTools, postEditorKeymap, postFormatCommand, postImageTransaction, selectedPostLink } from '../utils/postRichCommands.js'
import { postRichSchema as schema, readPostDocument, writePostDocument } from '../utils/postRichDocument.js'
import { postMediaUrl } from '../api/forumMedia.js'

function editorAttributes(error, disabled) {
  return ({ doc }) => ({
    id: 'post-content', class: 'post-rich-input post-body-markdown', role: 'textbox',
    'aria-label': 'Body', 'aria-labelledby': 'post-body-label', 'aria-multiline': 'true', 'aria-readonly': String(Boolean(disabled)),
    'aria-invalid': String(Boolean(error)), ...(error ? { 'aria-describedby': 'post-content-error' } : {}),
    'data-empty': String(doc.childCount === 1 && doc.firstChild.type === schema.nodes.paragraph && !doc.firstChild.content.size),
    'data-placeholder': 'Write your post...', 'aria-placeholder': 'Write your post...',
  })
}

export default function RichPostInput({ ref, value, contentFormat, disabled, error, media, imageSources, onChange, onNotice, onActiveChange, onRequestLink, onUnsupported }) {
  const host = useRef(null)
  const editor = useRef(null)
  const latest = useRef(null)
  const source = useRef(null)
  const active = useRef([])
  const focusAfterUpload = useRef(false)
  const nodeViews = useMemo(() => ({
    image(node) {
      const { id, alt } = node.attrs
      const figure = document.createElement('figure')
      figure.className = 'post-body-figure'
      if (media?.some(item => item.id === id && item.kind === 'image' && item.placement === 'body')) {
        const image = document.createElement('img')
        image.className = 'post-inline-image'
        image.alt = alt
        image.src = imageSources?.[id] || postMediaUrl(id)
        figure.append(image)
      } else {
        figure.textContent = alt || 'Image unavailable'
      }
      return { dom: figure }
    },
  }), [media, imageSources])
  useLayoutEffect(() => {
    latest.current = { value, contentFormat, disabled, error, nodeViews, onChange, onNotice, onActiveChange, onRequestLink, onUnsupported }
  })

  useImperativeHandle(ref, () => ({
    run(action, href) {
      const view = editor.current
      if (!view || !view.editable) return false
      const applied = postFormatCommand(view.state, action, href)?.(view.state, view.dispatch, view)
      view.focus()
      return Boolean(applied)
    },
    insertImage(id, alt, register) {
      const view = editor.current
      if (!view) return
      const tr = postImageTransaction(view.state, id, alt)
      if (!tr) {
        latest.current.onNotice('Place the cursor in a body paragraph to insert an image.')
        return
      }
      if (writePostDocument(tr.doc).length > POST_BODY_LIMIT) {
        latest.current.onNotice('This change would exceed the 10,000-character limit.')
        return
      }
      register()
      view.dispatch(tr.scrollIntoView())
      if (view.editable) view.focus()
      else focusAfterUpload.current = true
    },
    selectedLink() {
      const state = editor.current?.state
      return state ? selectedPostLink(state) : ''
    },
    focus() { editor.current?.focus() },
  }), [])

  useLayoutEffect(() => {
    if (host.current?.nodeType !== 1) return
    const initial = latest.current
    const doc = readPostDocument(initial.value, initial.contentFormat)
    if (!doc) {
      initial.onUnsupported()
      return
    }
    const plugins = [history(), postEditorKeymap(() => latest.current.onRequestLink()), keymap(baseKeymap)]
    const view = new EditorView(host.current, {
      state: EditorState.create({ doc, plugins }),
      editable: () => !latest.current.disabled,
      attributes: editorAttributes(initial.error, initial.disabled),
      nodeViews: initial.nodeViews,
      dispatchTransaction(transaction) {
        const props = latest.current
        let markdown
        if (transaction.docChanged) {
          markdown = writePostDocument(transaction.doc)
          if (markdown.length > POST_BODY_LIMIT) {
            props.onNotice('This change would exceed the 10,000-character limit.')
            this.updateState(this.state)
            return
          }
        }
        this.updateState(this.state.apply(transaction))
        if (transaction.docChanged) {
          source.current = { value: markdown, contentFormat: 'markdown' }
          props.onNotice('')
          props.onChange(markdown, 'markdown')
        }
        const next = activePostTools(this.state)
        if (next.join() !== active.current.join()) {
          active.current = next
          props.onActiveChange(next)
        }
      },
    })
    editor.current = view
    source.current = { value: initial.value, contentFormat: initial.contentFormat }
    active.current = activePostTools(view.state)
    initial.onActiveChange(active.current)
    return () => { view.destroy(); editor.current = null }
  }, [])

  useLayoutEffect(() => {
    const view = editor.current
    if (!view || (value === source.current.value && contentFormat === source.current.contentFormat)) return
    const doc = readPostDocument(value, contentFormat)
    if (!doc) {
      latest.current.onUnsupported()
      return
    }
    view.updateState(EditorState.create({ doc, plugins: view.state.plugins }))
    source.current = { value, contentFormat }
    active.current = activePostTools(view.state)
    latest.current.onActiveChange(active.current)
  }, [value, contentFormat])

  useLayoutEffect(() => {
    editor.current?.setProps({ editable: () => !disabled, attributes: editorAttributes(error, disabled), nodeViews })
    if (!disabled && focusAfterUpload.current) {
      focusAfterUpload.current = false
      editor.current?.focus()
    }
  }, [disabled, error, nodeViews])

  return <div ref={host} className="post-rich-input-host" />
}
