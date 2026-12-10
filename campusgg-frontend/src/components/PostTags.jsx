import { useState } from 'react'
import { Check, Plus, Tag, X } from 'lucide-react'

const suggestions = ['Discussion', 'Question', 'Guide', 'Strategy', 'LFG', 'Highlights']

export default function PostTags({ tags, onChange, disabled }) {
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState('')
  const atLimit = tags.length >= 5
  const candidate = custom.trim()
  const canAdd = candidate && !atLimit && !tags.some(tag => tag.toLowerCase() === candidate.toLowerCase())

  function addCustom() {
    if (!canAdd) return
    onChange([...tags, candidate])
    setCustom('')
  }

  return <div className="post-tags-control">
    <div className="post-tag-strip">
      <button type="button" className="composer-tool" aria-expanded={open} disabled={disabled}
        onClick={() => setOpen(!open)}><Tag size={15} aria-hidden="true" />{tags.length ? 'Edit tags' : 'Add tags'}</button>
      {tags.map(tag => <button key={tag} type="button" className="post-tag" aria-label={`Remove tag ${tag}`}
        disabled={disabled} onClick={() => onChange(tags.filter(item => item !== tag))}>{tag}<X size={12} aria-hidden="true" /></button>)}
    </div>
    {open && <div className="post-tag-picker" role="group" aria-label="Post tags">
      <div className="post-tag-strip">{suggestions.map(tag => {
        const selected = tags.some(item => item.toLowerCase() === tag.toLowerCase())
        return <button type="button" className="post-tag-option" key={tag} aria-pressed={selected}
          disabled={disabled || (!selected && atLimit)}
          onClick={() => onChange(selected ? tags.filter(item => item.toLowerCase() !== tag.toLowerCase()) : [...tags, tag])}>
          {selected && <Check size={13} aria-hidden="true" />}{tag}
        </button>
      })}</div>
      <div className="post-custom-tag">
        <input aria-label="Custom tag" placeholder="Custom tag" maxLength={24} value={custom}
          disabled={disabled || atLimit} onChange={event => setCustom(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); addCustom() } }} />
        <button className="composer-tool" type="button" disabled={disabled || !canAdd} onClick={addCustom}>
          <Plus size={14} aria-hidden="true" />Add
        </button>
        <small aria-live="polite">{tags.length} / 5</small>
      </div>
    </div>}
  </div>
}
