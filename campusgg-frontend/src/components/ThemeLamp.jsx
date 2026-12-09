import { useEffect, useRef, useState } from 'react'
import './ThemeLamp.css'

const maxPull = 40
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function ThemeLamp() {
  const bulb = useRef(null)
  const gesture = useRef(null)
  const frame = useRef(0)
  const transition = useRef(null)
  const length = useRef(0)
  const [cord, setCord] = useState({ length: 0, angle: 0 })
  const [light, setLight] = useState(() => document.documentElement.dataset.theme === 'light')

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
    const next = root.dataset.theme === 'light' ? 'dark' : 'light'
    const apply = () => {
      root.dataset.theme = next
      setLight(next === 'light')
      try { localStorage.setItem('campusgg-theme', next) } catch { /* Storage may be unavailable. */ }
    }
    if (!document.startViewTransition || reducedMotion()) { apply(); return }
    if (transition.current) return
    const rect = bulb.current.getBoundingClientRect()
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
      <defs>
        <linearGradient id="lamp-metal"><stop stopColor="#473a28"/><stop offset=".24" stopColor="#b49962"/><stop offset=".48" stopColor="#f1d79a"/><stop offset=".8" stopColor="#a58046"/><stop offset="1" stopColor="#69522f"/></linearGradient>
        <radialGradient id="lamp-glow"><stop stopColor="#ffe1a0" stopOpacity=".64"/><stop offset="1" stopColor="#ffdf9c" stopOpacity="0"/></radialGradient>
      </defs>
      <g strokeLinecap="round">
        <path d="M50 0v32" stroke="currentColor" strokeWidth="2"/>
        <path d="M43 31h14v12H43z" fill="url(#lamp-metal)"/>
        <g transform={`rotate(${cord.angle} 79 59)`} stroke="currentColor" strokeWidth="1.8">
          <path d={`M79 59 Q78 76 79 ${98 + cord.length}`}/>
          <circle cx="79" cy={104 + cord.length} r="5"/>
        </g>
        <circle className="lamp-halo" cx="50" cy="72" r="38" fill="url(#lamp-glow)"/>
        <ellipse ref={bulb} className="lamp-bulb" cx="50" cy="69" rx="10" ry="9"/>
        <path d="M14 64c6-3 10-8 16-16 5-7 12-10 20-10s15 3 20 10c6 8 10 13 16 16v3H14z" fill="url(#lamp-metal)" stroke="#78603c"/>
        <path d="M14 66q36 8 72 0" stroke="#f3d99b" strokeWidth="3"/>
      </g>
    </svg>
  </button>
}
