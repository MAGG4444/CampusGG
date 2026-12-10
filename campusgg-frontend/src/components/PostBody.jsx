import { createContext, useContext, useState } from 'react'
import Markdown from 'react-markdown'
import remarkDirective from 'remark-directive'
import remarkGfm from 'remark-gfm'
import { postMediaUrl } from '../api/forumMedia.js'
import { postImageBlock, safePostLink } from '../utils/postMarkdown.js'
import './PostBody.css'

function annotateInlineFormats() {
  return (tree, file) => {
    function visit(node) {
      const image = postImageBlock(node)
      if (image) {
        node.data = { hName: 'figure', hProperties: { 'data-media-id': image.id, 'data-alt': image.alt } }
        node.children = []
      } else if (node.type === 'textDirective' && node.name === 'sup') {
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

const BodyMedia = createContext(null)

function BodyFigure({ 'data-media-id': id, 'data-alt': alt }) {
  const { media, imageSources, onOpenImage } = useContext(BodyMedia)
  if (!media?.some(item => item.id === id && item.kind === 'image' && item.placement === 'body')) {
    return alt ? <p>{alt}</p> : null
  }
  const image = <img className="post-inline-image" src={imageSources?.[id] || postMediaUrl(id)}
    alt={alt || 'Post image'} loading="lazy" />
  return <figure className="post-body-figure">
    {onOpenImage ? <button type="button" aria-label={alt ? `Enlarge image: ${alt}` : 'Enlarge image'}
      aria-haspopup="dialog" onClick={event => onOpenImage(id, event.currentTarget)}>{image}</button> : image}
  </figure>
}

const plugins = [remarkGfm, remarkDirective, annotateInlineFormats]
const elements = {
  figure: BodyFigure,
  a: ({ href, children }) => href ? <a href={href} rel="ugc nofollow noopener noreferrer" target="_blank">{children}</a> : <>{children}</>,
  img: ({ alt }) => <>{alt}</>,
  span: ({ className, children }) => className === 'post-spoiler' ? <Spoiler>{children}</Spoiler> : <span>{children}</span>,
  table: ({ children }) => <div className="post-body-table"><table>{children}</table></div>,
}

export default function PostBody({ content, contentFormat, media, imageSources, onOpenImage }) {
  if (!content) return null
  if (contentFormat !== 'markdown') return <p className="post-body-plain">{content}</p>
  return (
    <div className="post-body-markdown">
      <BodyMedia.Provider value={{ media, imageSources, onOpenImage }}>
        <Markdown remarkPlugins={plugins} components={elements} urlTransform={safePostLink} skipHtml>{content}</Markdown>
      </BodyMedia.Provider>
    </div>
  )
}
