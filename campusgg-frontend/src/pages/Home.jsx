import campusLogo from '../assets/campusgg_logo.svg'
import { ArrowRight, Gamepad2, MessageSquareText, ShieldCheck, UsersRound, Zap } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import RevealText, { RevealUnit } from '../components/RevealText.jsx'
import { inkNavigate } from '../utils/inkNavigate.js'
import { useNavigate, Link } from 'react-router-dom'
import './Home.css'

const highlights = [
  { icon: UsersRound, title: 'Find your squad', text: 'Discover players by game, skill level, and the kind of session you want to play.' },
  { icon: MessageSquareText, title: 'Trade game knowledge', text: 'Join campus conversations about strategy, tournaments, team building, and the latest meta.' },
  { icon: ShieldCheck, title: 'Build your circle', text: 'Turn quick queues into reliable connections with players from your campus community.' },
]

function SquadAvatar({ start, curve, pose, hintOrder, children }) {
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const drag = useRef(null)
  const frame = useRef(0)
  const avatar = useRef(null)
  const interacted = useRef(false)

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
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
          if (t >= .72 || motion.matches) { setOffset({ x: 0, y: 0 }); return }
          const lift = 24 * Math.exp(-5 * t) * Math.sin(15 * t)
          setOffset({ x: (hintOrder === 0 ? -.45 : .45) * lift, y: -lift })
          frame.current = requestAnimationFrame(hint)
        }
        frame.current = requestAnimationFrame(hint)
      }, 720 + hintOrder * 160)
    }, { threshold: .6 }) : null
    observer?.observe(avatar.current.ownerSVGElement)
    return () => {
      observer?.disconnect()
      clearTimeout(timer)
      cancelAnimationFrame(frame.current)
    }
  }, [hintOrder])

  function point(event) {
    const matrix = event.currentTarget.ownerSVGElement.getScreenCTM()
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
  }

  function grab(event) {
    if (event.button !== 0 || drag.current) return
    interacted.current = true
    cancelAnimationFrame(frame.current)
    const cursor = point(event)
    drag.current = { id: event.pointerId, x: cursor.x - offset.x, y: cursor.y - offset.y }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event) {
    if (drag.current?.id !== event.pointerId) return
    const cursor = point(event)
    const x = cursor.x - drag.current.x
    const y = cursor.y - drag.current.y
    const scale = Math.min(1, 40 / (Math.hypot(x, y) || 1))
    setOffset({ x: x * scale, y: y * scale })
  }

  function release(event) {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setOffset({ x: 0, y: 0 })
      return
    }
    const begin = performance.now()
    function settle(now) {
      const t = (now - begin) / 1000
      if (t >= .65) { setOffset({ x: 0, y: 0 }); return }
      const k = Math.exp(-9 * t) * (Math.cos(16 * t) + 9 / 16 * Math.sin(16 * t))
      setOffset({ x: offset.x * k, y: offset.y * k })
      frame.current = requestAnimationFrame(settle)
    }
    frame.current = requestAnimationFrame(settle)
  }

  return <>
    <path className="squad-links" d={`M${start[0] + offset.x} ${start[1] + offset.y}${curve}`} />
    <g ref={avatar} className="squad-avatar" transform={`translate(${offset.x} ${offset.y}) ${pose}`}
      onPointerDown={grab} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      {children}
    </g>
  </>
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
        </div>

        <div className="arena-reveal"><div className="home-arena">
          <svg className="squad-map" viewBox="0 0 440 360" fill="none" aria-hidden="true" focusable="false">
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
            <SquadAvatar hintOrder={0} start={[88, 103]} curve="C88 151 125 170 161 170" pose="translate(52 49) rotate(-8 34 34)">
              <path className="squad-bubble" d="M13 0h42q13 0 13 13v40q0 13-13 13H42l-11 9v-9H13Q0 66 0 53V13Q0 0 13 0Z" />
              <path fill="#e9bc62" d="M14 18h6v6h6v-6h16v6h6v-6h6v24h-6v6H20v-6h-6z" />
              <path fill="#20252c" d="M22 30h6v6h-6zm18 0h6v6h-6zm-10 9h8v4h-8z" />
            </SquadAvatar>
            <SquadAvatar hintOrder={1} start={[352, 82]} curve="C305 82 296 131 270 145" pose="translate(325 53) rotate(9 26 26)">
              <path className="squad-bubble" d="M10 0h33q10 0 10 10v31q0 10-10 10H22l-10 7v-7h-2Q0 51 0 41V10Q0 0 10 0Z" />
              <path fill="#94d5c6" d="M16 10h4v5h14v-5h4v5h-4v4h5v5h5v12h-5v-5h-5v6h-5v-5h-6v5h-5v-6h-5v5H8V24h5v-5h7v-4h-4z" />
              <path fill="#20252c" d="M18 23h5v5h-5zm13 0h5v5h-5z" />
            </SquadAvatar>
            <SquadAvatar hintOrder={2} start={[319, 288]} curve="C283 288 293 238 257 230" pose="translate(311 254) rotate(6 28 28)">
              <path className="squad-bubble" d="M11 0h34q11 0 11 11v33q0 11-11 11H24l-10 7v-7h-3Q0 55 0 44V11Q0 0 11 0Z" />
              <path fill="#beb0e3" d="M12 11h7v6h18v-6h7v24h-5v5H17v-5h-5z" />
              <path fill="#20252c" d="M18 23h7v5h-7zm14 0h7v5h-7zm-7 9h7v3h-7z" />
            </SquadAvatar>
          </svg>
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
