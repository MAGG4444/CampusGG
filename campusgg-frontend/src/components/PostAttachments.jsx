import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ExternalLink, ImagePlus, Link as LinkIcon, Maximize2, Minimize2, Replace, X } from 'lucide-react'
import { postMediaUrl, previewPostMedia, uploadPostMedia } from '../api/forumMedia.js'
import { safePostLink } from '../utils/postMarkdown.js'
import PostBody from './PostBody.jsx'
import './PostAttachments.css'

const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm']

function MediaGrid({ media, children }) {
  const threeImages = media.length === 3 && media.every(item => item.kind === 'image')
  return <div className="post-media-grid" data-count={media.length} data-three-images={threeImages || undefined}>
    {children}
  </div>
}

function MediaItem({ item, url, index }) {
  const label = `Attached ${item.kind} ${index + 1}`
  return item.kind === 'video'
    ? <video src={url} controls playsInline preload="metadata" aria-label={label} />
    : <img src={url} alt={label} loading="lazy" />
}

function DraftMedia({ item, file, token, index }) {
  const [preview, setPreview] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    let objectUrl
    async function load() {
      try {
        const blob = file || await previewPostMedia(item.id, token, controller.signal)
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setPreview({ id: item.id, url: objectUrl })
      } catch {
        if (!controller.signal.aborted) setPreview({ id: item.id, error: true })
      }
    }
    void load()
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [file, item.id, token])
  if (preview?.id === item.id && preview.url) return <MediaItem item={item} index={index} url={preview.url} />
  return <span className="post-preview-status" role="status">{preview?.error ? 'Preview unavailable' : 'Loading preview…'}</span>
}

function PublishedVideo({ url, index }) {
  const player = useRef(null)
  const [expanded, setExpanded] = useState(false)
  const label = `${expanded ? 'Reduce' : 'Enlarge'} video ${index + 1}`

  async function toggleSize() {
    if (expanded) {
      setExpanded(false)
      return
    }
    const video = player.current
    try {
      if (video.requestFullscreen && document.fullscreenEnabled) {
        await video.requestFullscreen()
        return
      }
      if (video.webkitEnterFullscreen && video.webkitSupportsFullscreen) {
        video.webkitEnterFullscreen()
        return
      }
    } catch {
      // Embedded browsers can restrict fullscreen playback.
    }
    setExpanded(true)
  }

  return <div className={`post-video-player${expanded ? ' is-expanded' : ''}`}>
    <video ref={player} src={url} controls playsInline preload="metadata" aria-label={`Attached video ${index + 1}`} />
    <button className="composer-icon post-video-size" type="button" aria-label={label} title={label} onClick={toggleSize}>
      {expanded ? <Minimize2 size={17} aria-hidden="true" /> : <Maximize2 size={17} aria-hidden="true" />}
    </button>
  </div>
}

export function PublishedAttachments({ media = [], linkUrl, content, contentFormat }) {
  const [imageId, setImageId] = useState(null)
  const viewer = useRef(null)
  const swipeStart = useRef(null)
  const gallery = media.filter(item => item.placement !== 'body')
  const images = [...media.filter(item => item.placement === 'body'), ...gallery].filter(item => item.kind === 'image')
  const position = images.findIndex(item => item.id === imageId)
  const image = images[position]
  const canBrowse = images.length > 1
  const href = safePostLink(linkUrl)

  function openImage(id, trigger) {
    trigger.focus({ preventScroll: true })
    setImageId(id)
    viewer.current.showModal()
  }

  function stepImage(direction) {
    setImageId(current => {
      const index = images.findIndex(item => item.id === current)
      return images[(index + direction + images.length) % images.length].id
    })
  }

  function startSwipe(event) {
    swipeStart.current = null
    if (!canBrowse || event.touches.length !== 1 || event.target.closest('button') ||
      (window.visualViewport?.scale ?? 1) > 1.01) return
    const touch = event.touches[0]
    swipeStart.current = { id: touch.identifier, x: touch.clientX, y: touch.clientY }
  }

  function endSwipe(event) {
    const start = swipeStart.current
    swipeStart.current = null
    if (!start || event.touches.length || (window.visualViewport?.scale ?? 1) > 1.01) return
    const touch = event.changedTouches[0]
    if (!touch || touch.identifier !== start.id) return
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) < 48 || Math.abs(dx) <= Math.abs(dy) * 1.5) return
    event.preventDefault()
    stepImage(dx < 0 ? 1 : -1)
  }

  return <>
    <PostBody content={content} contentFormat={contentFormat} media={media} onOpenImage={openImage} />
    {(gallery.length > 0 || href) && <div className="post-attachments">
      {gallery.length > 0 && <MediaGrid media={gallery}>{gallery.map((item, index) => {
        const url = postMediaUrl(item.id)
        if (item.kind === 'video') return <PublishedVideo key={item.id} url={url} index={index} />
        return <button type="button" key={item.id} className="post-image-thumb" aria-haspopup="dialog"
          aria-label={`Enlarge image ${index + 1}`} onClick={event => openImage(item.id, event.currentTarget)}>
          <MediaItem item={item} index={index} url={url} /></button>
      })}</MediaGrid>}
      {href && <a className="post-attached-link" href={href} target="_blank" rel="noopener noreferrer ugc">
        <LinkIcon size={17} aria-hidden="true" /><span>{href}</span><ExternalLink size={14} aria-hidden="true" />
      </a>}
    </div>}
    {images.length > 0 && <dialog ref={viewer} className="post-image-viewer" data-browse={canBrowse || undefined} aria-label="Expanded image"
      onClose={() => { swipeStart.current = null; setImageId(null) }}
      onTouchStart={startSwipe} onTouchEnd={endSwipe} onTouchCancel={() => { swipeStart.current = null }}
      onKeyDown={event => {
        if (!image || !canBrowse || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
        event.preventDefault()
        stepImage(event.key === 'ArrowLeft' ? -1 : 1)
      }}
      onClick={event => { if (event.target === event.currentTarget) viewer.current.close() }}>
      <button type="button" aria-label="Close image viewer" className="composer-icon post-image-close"
        onClick={() => viewer.current.close()}><X size={21} aria-hidden="true" /></button>
      {image && <div className="post-viewer-stage">
        <img key={image.id} src={postMediaUrl(image.id)} alt={`Attached image ${position + 1}`} onLoad={event => {
          const img = event.currentTarget
          img.style.setProperty('--image-ratio', String(img.naturalWidth / img.naturalHeight))
        }} />
        {canBrowse && <>
          <button className="post-viewer-arrow previous" type="button" aria-label="Previous image"
            onClick={() => stepImage(-1)}><ChevronLeft aria-hidden="true" /></button>
          <button className="post-viewer-arrow next" type="button" aria-label="Next image"
            onClick={() => stepImage(1)}><ChevronRight aria-hidden="true" /></button>
          <span className="post-viewer-count" role="status" aria-atomic="true">{position + 1} / {images.length}</span>
        </>}
      </div>}
    </dialog>}
  </>
}

export function AttachmentEditor({ media, publishedMedia = [], maxAttachments = 4, linkUrl, onChange, token, busy, uploading, onUploading, error }) {
  const [linkOpen, setLinkOpen] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [files, setFiles] = useState({})
  const input = useRef(null)
  const replacement = useRef(null)
  const upload = useRef(null)
  useEffect(() => () => {
    if (upload.current) {
      upload.current.abort()
      onUploading(false)
    }
  }, [onUploading])

  function openPicker(id = null) {
    replacement.current = id
    input.current.multiple = id === null
    input.current.click()
  }

  async function selectFiles(event) {
    const picked = Array.from(event.target.files)
    event.target.value = ''
    const replaceIndex = media.findIndex(item => item.id === replacement.current)
    replacement.current = null
    if (!picked.length || busy || upload.current) return
    setUploadError('')
    if (replaceIndex < 0 && picked.length + media.length > maxAttachments) {
      setUploadError('Choose up to four attachments per post.')
      return
    }
    for (const file of picked) {
      const limit = file.type.startsWith('video/') ? 24 : 8
      if (!acceptedTypes.includes(file.type) || !file.size || file.size > limit * 1024 * 1024) {
        setUploadError(`Check “${file.name}”. Choose a JPEG, PNG or WebP up to 8 MB, or an MP4 or WebM up to 24 MB.`)
        return
      }
    }
    const controller = new AbortController()
    upload.current = controller
    onUploading(true)
    const next = [...media]
    try {
      for (const file of picked) {
        const { id, kind } = await uploadPostMedia(file, token, controller.signal)
        if (controller.signal.aborted) return
        setFiles(current => {
          const nextFiles = { ...current, [id]: file }
          if (replaceIndex >= 0) delete nextFiles[media[replaceIndex].id]
          return nextFiles
        })
        if (replaceIndex >= 0) next[replaceIndex] = { id, kind }
        else next.push({ id, kind })
        onChange('media', [...next])
      }
    } catch (err) {
      if (!controller.signal.aborted) setUploadError(err.message || 'Upload failed. Try again.')
    } finally {
      upload.current = null
      if (!controller.signal.aborted) onUploading(false)
    }
  }

  return <section className="post-attachment-editor" aria-label="Media and link">
    <div className="post-attachment-actions">
      <input type="file" ref={input} hidden multiple accept={acceptedTypes.join(',')} onChange={selectFiles} />
      <button type="button" className="composer-tool" disabled={busy || media.length >= maxAttachments}
        onClick={() => openPicker()}><ImagePlus size={16} aria-hidden="true" />Add images or video</button>
      <button type="button" className="composer-tool" disabled={busy || Boolean(linkUrl) || linkOpen}
        onClick={() => setLinkOpen(true)}><LinkIcon size={16} aria-hidden="true" />Add link</button>
      {uploading && <small role="status">Uploading…</small>}
    </div>
    {(linkOpen || linkUrl) && <div className="post-link-input">
      <LinkIcon size={16} aria-hidden="true" />
      <input type="url" aria-label="Attached link" placeholder="https://example.com" maxLength={2048}
        autoFocus={linkOpen} value={linkUrl} disabled={busy} aria-invalid={Boolean(error)}
        onChange={event => onChange('linkUrl', event.target.value)} />
      <button type="button" className="composer-icon" aria-label="Remove link" disabled={busy}
        onClick={() => { onChange('linkUrl', ''); setLinkOpen(false) }}><X size={16} aria-hidden="true" /></button>
    </div>}
    {error && <div className="field-error" role="alert">{error}</div>}
    {media.length > 0 && <MediaGrid media={media}>{media.map((item, index) =>
      <div className="post-media-thumb" key={item.id}>
        {publishedMedia.some(existing => existing.id === item.id)
          ? <MediaItem item={item} index={index} url={postMediaUrl(item.id)} />
          : <DraftMedia item={item} index={index} file={files[item.id]} token={token} />}
        <div className="post-media-thumb-actions">
          <button type="button" className="composer-icon" disabled={busy} aria-label={`Replace ${item.kind} ${index + 1}`}
            title="Replace attachment" onClick={() => openPicker(item.id)}><Replace size={15} aria-hidden="true" /></button>
          <button type="button" className="composer-icon" disabled={busy} aria-label={`Remove ${item.kind} ${index + 1}`}
            title="Remove attachment" onClick={() => {
              setFiles(current => { const next = { ...current }; delete next[item.id]; return next })
              onChange('media', media.filter(entry => entry.id !== item.id))
            }}>
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </div>)}</MediaGrid>}
    {uploadError && <div className="field-error" role="alert">{uploadError}</div>}
  </section>
}
