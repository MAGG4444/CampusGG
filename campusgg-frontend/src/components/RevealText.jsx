import { useLayoutEffect, useRef, useState } from 'react'

const sequences = new WeakMap()
function lineObserver(page) {
  if (sequences.has(page)) return sequences.get(page)
  let nextStart = 0
  const observer = new IntersectionObserver(entries => {
    // Unit masks mount before measured lines. Sequence them in reading order.
    const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) =>
      a.target.compareDocumentPosition(b.target) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)
    const now = performance.now()
    nextStart = Math.max(now, nextStart)
    visible.forEach(({ target }) => {
      const delay = (nextStart - now) + 'ms'
      target.style.setProperty('--reveal-delay', delay)
      if (target.matches('.home-hero .page-kicker .reveal-mask') && !page.dataset.heroVisible) {
        page.style.setProperty('--hero-reveal-delay', delay)
        page.dataset.heroVisible = 'true'
      }
      nextStart += 120
      target.dataset.visible = 'true'
      observer.unobserve(target)
    })
  })
  sequences.set(page, observer)
  return observer
}

function observeMask(node) {
  if (!node) return
  if (!window.IntersectionObserver) {
    node.dataset.finished = 'true'
    return
  }
  const observer = lineObserver(node.closest('.home-page'))
  observer.observe(node)
  return () => observer.unobserve(node)
}

// The mask owns the clipping and its child owns the reveal transform.
export function RevealUnit({ children, className = '', as: Wrapper = 'div' }) {
  const finish = event => { event.currentTarget.dataset.finished = 'true' }
  return <Wrapper className={`reveal-unit ${className}`} ref={observeMask} onFocusCapture={finish}
    onAnimationEnd={event => {
      if (event.animationName === 'home-line' && event.target === event.currentTarget.firstElementChild) finish(event)
    }}>
    <Wrapper className="reveal-unit-inner">{children}</Wrapper>
  </Wrapper>
}

// Measure the actual wrapped text. Its accessible copy continues to size the
// copy while the visual lines animate independently above it.
export default function RevealText({ children, keepLines = false }) {
  const source = useRef(null)
  const [lines, setLines] = useState([])
  useLayoutEffect(() => {
    const node = source.current
    if (!node || !window.ResizeObserver || !window.IntersectionObserver) return
    const range = document.createRange()
    function measure() {
      const bounds = node.getBoundingClientRect()
      const rows = []
      for (const match of children.matchAll(/\S+/g)) {
        range.setStart(node.firstChild, match.index)
        range.setEnd(node.firstChild, match.index + match[0].length)
        const rect = range.getBoundingClientRect()
        const top = rect.top - bounds.top
        const last = rows.at(-1)
        if (last && Math.abs(last.top - top) < 2) last.text += ' ' + match[0]
        else rows.push({ top, left: rect.left - bounds.left, text: match[0] })
      }
      setLines(rows)
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(node)
    document.fonts?.addEventListener('loadingdone', measure)
    return () => { resize.disconnect(); document.fonts?.removeEventListener('loadingdone', measure) }
  }, [children])
  return <span className={keepLines ? "reveal-text reveal-text-persistent" : "reveal-text"}>
    <span ref={source} className="reveal-source">{children}</span>
    {lines.map((line, index) => <span aria-hidden="true" className="reveal-mask" ref={observeMask} key={index}
      onAnimationEnd={keepLines ? undefined : event => { event.currentTarget.dataset.finished = 'true' }}
      style={{ top: keepLines ? line.top - lines[0].top : Math.round(line.top), left: line.left }}>
      <span>{line.text}</span></span>)}
  </span>
}
