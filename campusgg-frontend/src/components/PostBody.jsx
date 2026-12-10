import { useState } from 'react'
import Markdown from 'react-markdown'
import remarkDirective from 'remark-directive'
import remarkGfm from 'remark-gfm'
import { safePostLink } from '../utils/postMarkdown.js'
import './PostBody.css'

function annotateInlineFormats() {
  return (tree, file) => {
    function visit(node) {
      if (node.type === 'textDirective' && node.name === 'sup') {
        node.data = { hName: 'sup' }
      } else if (node.type === 'textDirective' && node.name === 'spoiler') {
        node.data = { hName: 'span', hProperties: { className: 'post-spoiler' } }
      } else if (node.type.endsWith('Directive')) {
        node.type = 'text'
        node.value = file.value.slice(node.position.start.offset, node.position.end.offset)
        delete node.children
      }
      node.children?.forEach(visit)
    }
    visit(tree)
  }
}

function Spoiler({ children }) {
  const [revealed, setRevealed] = useState(false)
  if (revealed) return <span className="post-spoiler-text">{children}</span>
  return <button type="button" className="post-spoiler-toggle" onClick={() => setRevealed(true)}>Reveal spoiler</button>
}

const plugins = [remarkGfm, remarkDirective, annotateInlineFormats]
const elements = {
  a: ({ href, children }) => href ? <a href={href} rel="ugc nofollow noopener noreferrer" target="_blank">{children}</a> : <>{children}</>,
  img: ({ alt }) => <>{alt}</>,
  span: ({ className, children }) => className === 'post-spoiler' ? <Spoiler>{children}</Spoiler> : <span>{children}</span>,
  table: ({ children }) => <div className="post-body-table"><table>{children}</table></div>,
}

export default function PostBody({ content, contentFormat }) {
  if (!content) return null
  if (contentFormat !== 'markdown') return <p className="post-body-plain">{content}</p>
  return (
    <div className="post-body-markdown">
      <Markdown remarkPlugins={plugins} components={elements} urlTransform={safePostLink} skipHtml>{content}</Markdown>
    </div>
  )
}
