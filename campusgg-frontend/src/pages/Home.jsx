import campusLogo from '../assets/campusgg_logo.svg'
import { ArrowRight, Gamepad2, MessageSquareText, ShieldCheck, UsersRound, Zap } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import RevealText, { RevealUnit } from '../components/RevealText.jsx'
import { inkNavigate } from '../utils/inkNavigate.js'
import { useNavigate, Link } from 'react-router-dom'
import VersionLabel from '../components/VersionLabel.jsx'
import './Home.css'

const highlights = [
  { icon: UsersRound, title: 'Find your squad', text: 'Discover players by game, skill level, and the kind of session you want to play.' },
  { icon: MessageSquareText, title: 'Trade game knowledge', text: 'Join campus conversations about strategy, tournaments, team building, and the latest meta.' },
  { icon: ShieldCheck, title: 'Build your circle', text: 'Turn quick queues into reliable connections with players from your campus community.' },
]

const center = { x: 0, y: 0 }
const reducedMotion = '(prefers-reduced-motion: reduce)'

function limitVector(x, y, limit) {
  const scale = Math.min(1, limit / (Math.hypot(x, y) || 1))
  return { x: x * scale, y: y * scale }
}

function pointerSample(event) {
  const svg = event.currentTarget.ownerSVGElement ?? event.currentTarget
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse())
  return { x: point.x, y: point.y, time: event.timeStamp }
}

function pointerVelocity(previous, next) {
  if (!previous || (next.x === previous.x && next.y === previous.y)) return null
  // A cursor pause is not part of the next flick.
  const elapsed = Math.min(40, Math.max(12, next.time - previous.time))
  return limitVector((next.x - previous.x) * 1000 / elapsed, (next.y - previous.y) * 1000 / elapsed, 400)
}

function springBack(frame, from, place, velocity = center, limit = 40) {
  cancelAnimationFrame(frame.current)
  const begin = performance.now()
  function settle(now) {
    const t = (now - begin) / 1000
    if (t >= .65) { place(center); return }
    const decay = Math.exp(-9 * t)
    const displacement = Math.cos(16 * t) + 9 / 16 * Math.sin(16 * t)
    const impulse = Math.sin(16 * t) / 16
    place(limitVector(
      decay * (from.x * displacement + velocity.x * impulse),
      decay * (from.y * displacement + velocity.y * impulse),
      limit,
    ))
    frame.current = requestAnimationFrame(settle)
  }
  frame.current = requestAnimationFrame(settle)
}

function SquadConnection({ start, curve, avatarOffset, pointer }) {
  const [bend, setBend] = useState(center)
  const position = useRef(center)
  const frame = useRef(0)
  const place = useCallback(next => {
    position.current = next
    setBend(next)
  }, [])

  useEffect(() => {
    const motion = matchMedia(reducedMotion)
    const stop = () => cancelAnimationFrame(frame.current)
    function reset(event) {
      if (!event.matches) return
      stop()
      place(center)
    }
    motion.addEventListener('change', reset)
    return () => {
      motion.removeEventListener('change', reset)
      stop()
    }
  }, [place])

  function flick(event) {
    if (event.pointerType !== 'mouse' || event.buttons || matchMedia(reducedMotion).matches) return
    const { previous, current } = pointer.current
    if (!current) return
    const velocity = pointerVelocity(previous, current)
    if (velocity) springBack(frame, position.current, place, velocity, 24)
  }

  const { x, y } = avatarOffset
  const [firstX, firstY, secondX, secondY, endX, endY] = curve
  const anchor = `M${start[0] + x} ${start[1] + y}`
  const endpoint = `${endX} ${endY}`
  const controlX = firstX + x * .65
  const controlY = firstY + y * .65
  return <>
    <path className="squad-link-hit" d={`${anchor}C${controlX} ${controlY} ${secondX} ${secondY} ${endpoint}`} onPointerMove={flick} />
    <path className="squad-links" d={`${anchor}C${controlX + bend.x} ${controlY + bend.y} ${secondX + bend.x} ${secondY + bend.y} ${endpoint}`} />
  </>
}

function SquadAvatar({ start, curve, pose, hintOrder, pointer, children }) {
  const [offset, setOffset] = useState(center)
  const position = useRef(center)
  const lastPointer = useRef(null)
  const drag = useRef(null)
  const frame = useRef(0)
  const avatar = useRef(null)
  const interacted = useRef(false)
  const place = useCallback(next => {
    position.current = next
    setOffset(next)
  }, [])

  useEffect(() => {
    const motion = matchMedia(reducedMotion)
    function resetMotion(event) {
      if (!event.matches || drag.current) return
      cancelAnimationFrame(frame.current)
      place(center)
    }
    motion.addEventListener('change', resetMotion)
    let timer
    const observer = !motion.matches && window.IntersectionObserver ? new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.intersectionRatio >= .6)) return
      observer.disconnect()
      timer = window.setTimeout(() => {
        if (interacted.current || motion.matches) return
        const begin = performance.now()
        function hint(now) {
          if (interacted.current) return
          const t = (now - begin) / 1000
          if (t >= .72 || motion.matches) { place(center); return }
          const lift = 24 * Math.exp(-5 * t) * Math.sin(15 * t)
          place({ x: (hintOrder === 0 ? -.45 : .45) * lift, y: -lift })
          frame.current = requestAnimationFrame(hint)
        }
        frame.current = requestAnimationFrame(hint)
      }, 720 + hintOrder * 160)
    }, { threshold: .6 }) : null
    observer?.observe(avatar.current.ownerSVGElement)
    return () => {
      motion.removeEventListener('change', resetMotion)
      observer?.disconnect()
      clearTimeout(timer)
      cancelAnimationFrame(frame.current)
    }
  }, [hintOrder, place])

  function grab(event) {
    if (event.button !== 0 || drag.current) return
    interacted.current = true
    cancelAnimationFrame(frame.current)
    lastPointer.current = null
    const cursor = pointerSample(event)
    drag.current = { id: event.pointerId, x: cursor.x - position.current.x, y: cursor.y - position.current.y }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function enter(event) {
    if (event.pointerType !== 'mouse' || drag.current) return
    lastPointer.current = pointerSample(event)
  }

  function move(event) {
    if (drag.current) {
      if (drag.current.id !== event.pointerId) return
      const cursor = pointerSample(event)
      place(limitVector(cursor.x - drag.current.x, cursor.y - drag.current.y, 40))
      return
    }
    if (event.pointerType !== 'mouse' || matchMedia(reducedMotion).matches) return
    const previous = lastPointer.current
    lastPointer.current = pointerSample(event)
    const speed = pointerVelocity(previous, lastPointer.current)
    if (!speed) return
    interacted.current = true
    springBack(frame, position.current, place, speed, 18)
  }

  function release(event) {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    lastPointer.current = null
    if (matchMedia(reducedMotion).matches) {
      place(center)
      return
    }
    springBack(frame, position.current, place)
  }

  const { x, y } = offset
  return <>
    <SquadConnection start={start} curve={curve} avatarOffset={offset} pointer={pointer} />
    <g ref={avatar} className="squad-avatar" transform={`translate(${x} ${y}) ${pose}`}
      onPointerEnter={enter} onPointerLeave={() => { lastPointer.current = null }}
      onPointerDown={grab} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      {children}
    </g>
  </>
}

function SquadMap() {
  const pointer = useRef({ previous: null, current: null })
  function clearPointer() {
    pointer.current = { previous: null, current: null }
  }

  function trackPointer(event) {
    if (event.pointerType !== 'mouse' || event.buttons || matchMedia(reducedMotion).matches) return
    pointer.current = { previous: pointer.current.current, current: pointerSample(event) }
  }

  return (
    <svg className="squad-map" viewBox="0 0 440 360" fill="none" aria-hidden="true" focusable="false"
      onPointerMoveCapture={trackPointer} onPointerDownCapture={clearPointer} onPointerLeave={clearPointer}>
      <defs>
        <pattern id="squad-dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="currentColor" />
        </pattern>
        <radialGradient id="squad-fade">
          <stop offset="0" stopColor="white" /><stop offset="1" stopColor="black" />
        </radialGradient>
        <mask id="squad-field"><ellipse cx="220" cy="180" rx="212" ry="165" fill="url(#squad-fade)" /></mask>
      </defs>
      <rect width="440" height="360" fill="url(#squad-dots)" mask="url(#squad-field)" opacity=".36" />
      <SquadAvatar pointer={pointer} hintOrder={0} start={[88, 103]} curve={[88, 151, 125, 170, 161, 170]} pose="translate(52 49) rotate(-8 34 34)">
        <path className="squad-bubble" d="M13 0h42q13 0 13 13v40q0 13-13 13H42l-11 9v-9H13Q0 66 0 53V13Q0 0 13 0Z" />
        <path fill="#e9bc62" d="M14 18h6v6h6v-6h16v6h6v-6h6v24h-6v6H20v-6h-6z" />
        <path fill="#20252c" d="M22 30h6v6h-6zm18 0h6v6h-6zm-10 9h8v4h-8z" />
      </SquadAvatar>
      <SquadAvatar pointer={pointer} hintOrder={1} start={[352, 82]} curve={[305, 82, 296, 131, 270, 145]} pose="translate(325 53) rotate(9 26 26)">
        <path className="squad-bubble" d="M10 0h33q10 0 10 10v31q0 10-10 10H22l-10 7v-7h-2Q0 51 0 41V10Q0 0 10 0Z" />
        <path fill="#94d5c6" d="M16 10h4v5h14v-5h4v5h-4v4h5v5h5v12h-5v-5h-5v6h-5v-5h-6v5h-5v-6h-5v5H8V24h5v-5h7v-4h-4z" />
        <path fill="#20252c" d="M18 23h5v5h-5zm13 0h5v5h-5z" />
      </SquadAvatar>
      <SquadAvatar pointer={pointer} hintOrder={2} start={[319, 288]} curve={[283, 288, 293, 238, 257, 230]} pose="translate(311 254) rotate(6 28 28)">
        <path className="squad-bubble" d="M11 0h34q11 0 11 11v33q0 11-11 11H24l-10 7v-7h-3Q0 55 0 44V11Q0 0 11 0Z" />
        <path fill="#beb0e3" d="M12 11h7v6h18v-6h7v24h-5v5H17v-5h-5z" />
        <path fill="#20252c" d="M18 23h7v5h-7zm14 0h7v5h-7zm-7 9h7v3h-7z" />
      </SquadAvatar>
    </svg>
  )
}

function Home() {
  const page = useRef(null)
  const navigate = useNavigate()
  const glow = useRef(null)

  function moveGlow(event) {
    if (event.pointerType !== 'mouse') return
    glow.current.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`
    glow.current.dataset.active = 'true'
  }
  useEffect(() => {
    if (!window.IntersectionObserver || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const elements = page.current.querySelectorAll('.home-section-heading h2, .home-highlight-card')
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting && entry.intersectionRatio >= .15) {
        entry.target.dataset.reveal = 'shown'
        observer.unobserve(entry.target)
      }
    }, { threshold: .15 })
    elements.forEach((node, i) => {
      node.dataset.reveal = 'waiting'
      node.style.setProperty('--delay', (i * 80) + 'ms')
      observer.observe(node)
    })
    return () => observer.disconnect()
  }, [])
  return (
    <div className="home-page" ref={page} onPointerMove={moveGlow} onPointerLeave={() => delete glow.current.dataset.active}>
      <div className="home-pointer-glow" ref={glow} aria-hidden="true" />
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <p className="page-kicker"><RevealText>Your campus. Your games. Your people.</RevealText></p>
          <h1 id="home-title">
            <span className="home-title-line"><RevealText keepLines>Find your squad</RevealText></span>
            <span className="home-title-line home-title-accent"><RevealText keepLines>Queue up together</RevealText></span>
            <RevealUnit as="span" className="home-title-rule"><span aria-hidden="true" /></RevealUnit>
          </h1>
          <p className="home-lede"><RevealText>CampusGG is the home base for finding teammates, joining focused lobbies, and sharing the conversations that make every game better.</RevealText></p>
          <div className="home-actions">
            <RevealUnit><Link onClick={event => inkNavigate(event, navigate)} className="home-primary-action" to="/lobby">Find Teammates <ArrowRight size={18} aria-hidden="true" /></Link></RevealUnit>
            <RevealUnit><Link onClick={event => inkNavigate(event, navigate)} className="home-secondary-action" to="/lobby">Explore lobbies</Link></RevealUnit>
            <RevealUnit><Link onClick={event => inkNavigate(event, navigate)} className="home-secondary-action" to="/forum">Visit the forum</Link></RevealUnit>
          </div>
          <div className="home-signal-row" aria-label="CampusGG community highlights">
            <RevealUnit><span className="home-signal"><Zap size={15} aria-hidden="true" /> Real-time discovery</span></RevealUnit>
            <RevealUnit><span className="home-signal"><Gamepad2 size={15} aria-hidden="true" /> All skill levels</span></RevealUnit>
          </div>
          <div className="home-version-terms">
            <VersionLabel />
          </div>
        </div>

        <div className="arena-reveal"><div className="home-arena">
          <SquadMap />
          <div className="arena-core">
            <img className="arena-logo" src={campusLogo} alt="" />
            <strong>CampusGG</strong>
            <span>Find your next team</span>
          </div>
        </div></div>
      </section>

      <section className="home-highlights" aria-labelledby="community-heading">
        <div className="home-section-heading">
          <p className="page-kicker"><RevealText>One community, every session</RevealText></p>
          <h2 id="community-heading">Everything you need to get in the game</h2>
        </div>
        <div className="home-highlight-grid">
          {highlights.map(({ icon: Icon, title, text }) => (
            <article className="home-highlight-card" key={title}>
              <span className="highlight-icon"><Icon size={22} aria-hidden="true" /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}

export default Home
