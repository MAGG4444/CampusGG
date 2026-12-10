import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { chaseAvatars } from './campus-chase/avatars.js'
import { getTheme, subscribeTheme } from '../utils/theme.js'
import './ThemeLamp.css'

const maxPull = 40
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function ThemeLamp() {
  const lightStrip = useRef(null)
  const gesture = useRef(null)
  const frame = useRef(0)
  const transition = useRef(null)
  const length = useRef(0)
  const [cord, setCord] = useState({ length: 0, angle: 0 })
  const light = useSyncExternalStore(subscribeTheme, getTheme) === 'light'

  useEffect(() => () => {
    cancelAnimationFrame(frame.current)
    transition.current?.skipTransition()
  }, [])

  function move(distance, angle = 0) {
    length.current = distance
    setCord({ length: distance, angle })
  }

  function pull(onComplete) {
    cancelAnimationFrame(frame.current)
    if (reducedMotion()) { onComplete?.(); return }
    const from = length.current
    const start = performance.now()
    function tick(now) {
      const t = Math.min(1, (now - start) / 90)
      move(from + (maxPull - from) * (1 - (1 - t) ** 2))
      if (t < 1) frame.current = requestAnimationFrame(tick)
      else onComplete?.()
    }
    frame.current = requestAnimationFrame(tick)
  }

  function release() {
    cancelAnimationFrame(frame.current)
    if (reducedMotion()) { move(0); return }
    const start = performance.now()
    const from = length.current
    function tick(now) {
      const t = Math.min(1, (now - start) / 800)
      const decay = (1 - t) ** 2
      move(from * decay * Math.cos(t * 12), 14 * decay * Math.sin(t * 17))
      if (t < 1) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }

  function switchTheme() {
    const root = document.documentElement
    const next = getTheme() === 'light' ? 'dark' : 'light'
    const apply = () => {
      root.dataset.theme = next
      try { localStorage.setItem('campusgg-theme', next) } catch { /* Storage may be unavailable. */ }
    }
    if (!document.startViewTransition || reducedMotion()) { apply(); return }
    if (transition.current) return
    const rect = lightStrip.current.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    root.style.setProperty('--lamp-origin', `${x}px ${y}px`)
    root.style.setProperty('--lamp-radius', `${Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)))}px`)
    root.classList.add('lamp-reveal')
    const reveal = document.startViewTransition(apply)
    transition.current = reveal
    reveal.finished.finally(() => {
      transition.current = null
      root.classList.remove('lamp-reveal')
    })
  }

  function press(event) {
    if (!event.isPrimary || event.button !== 0 || transition.current) return
    cancelAnimationFrame(frame.current)
    gesture.current = { id: event.pointerId, y: event.clientY, dragged: false }
    event.currentTarget.setPointerCapture(event.pointerId)
    pull()
  }
  function drag(event) {
    if (gesture.current?.id !== event.pointerId || reducedMotion()) return
    const delta = event.clientY - gesture.current.y
    if (Math.abs(delta) > 3 || gesture.current.dragged) {
      gesture.current.dragged = true
      cancelAnimationFrame(frame.current)
      move(Math.min(maxPull, Math.max(0, delta)))
    }
  }
  function finish(event, activate) {
    if (gesture.current?.id !== event.pointerId) return
    const { dragged } = gesture.current
    gesture.current = null
    if (activate && !dragged && length.current < maxPull) pull(release)
    else release()
    if (activate) switchTheme()
  }

  return <button type="button" className="theme-lamp" role="switch" aria-label="Light mode"
    aria-checked={light} title={light ? 'Switch to dark mode' : 'Switch to light mode'}
    onPointerDown={press} onPointerMove={drag} onPointerUp={e => finish(e, true)}
    onPointerCancel={e => finish(e, false)} onLostPointerCapture={e => finish(e, false)}
    onKeyDown={e => {
      if (e.key !== ' ' && e.key !== 'Enter') return
      e.preventDefault()
      if (!e.repeat && !transition.current) pull()
    }}
    onKeyUp={e => {
      if (e.key !== ' ' && e.key !== 'Enter') return
      e.preventDefault()
      if (!transition.current) { release(); switchTheme() }
    }}
    onBlur={() => { if (!gesture.current && length.current) release() }}
    onClick={e => { if (e.detail === 0 && !transition.current) { pull(release); switchTheme() } }}>
    <svg width="116" height="165" viewBox="0 0 116 165" fill="none" aria-hidden="true">
      <path className="beacon-hanger" d="M55 0v17m-24 16 24-16 24 16" strokeWidth="2" strokeLinejoin="round" />
      <g className="beacon-cord" transform={`rotate(${cord.angle} 99 63)`} strokeWidth="2" strokeLinecap="round">
        <path d={`M99 63 Q98 80 99 ${99 + cord.length}`} />
        <rect x="94" y={99 + cord.length} width="10" height="13" rx="5" />
      </g>
      <ellipse className="beacon-glow" cx="55" cy="75" rx="34" ry="4" />
      <path className="beacon-case" d="M12 31h86l8 8v23l-9 10H13L4 62V39z" />
      <path className="beacon-glass" d="M15 36h80l5 5v18l-5 5H15l-5-5V41z" />
      <g className="beacon-crew">
        {chaseAvatars.map(({ name, cx, cy, width, body, face }, index) => (
          <g key={name} transform={`translate(${30 + index * 25} ${index === 1 ? 49 : 51}) scale(${20 / width}) translate(${-cx} ${-cy})`}>
            <path className="beacon-player" d={body} />
            <path className="beacon-glass" d={face} />
          </g>
        ))}
      </g>
      <rect ref={lightStrip} className="beacon-strip" x="22" y="67" width="66" height="3" rx="1" />
    </svg>
  </button>
}
