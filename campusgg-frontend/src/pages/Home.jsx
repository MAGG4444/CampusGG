import { ArrowRight, Gamepad2, MessageSquareText, ShieldCheck, UsersRound, Zap } from 'lucide-react'
import { useEffect, useRef } from 'react'
import RevealText, { RevealUnit } from '../components/RevealText.jsx'
import { inkNavigate } from '../utils/inkNavigate.js'
import { useNavigate, Link } from 'react-router-dom'
import './Home.css'

const highlights = [
  { icon: UsersRound, title: 'Find your squad', text: 'Discover players by game, skill level, and the kind of session you want to play.' },
  { icon: MessageSquareText, title: 'Trade game knowledge', text: 'Join campus conversations about strategy, tournaments, team building, and the latest meta.' },
  { icon: ShieldCheck, title: 'Build your circle', text: 'Turn quick queues into reliable connections with players from your campus community.' },
]

function Home() {
  const page = useRef(null)
  const navigate = useNavigate()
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
    <div className="home-page" ref={page}>
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <p className="page-kicker"><RevealText>Your campus. Your games. Your people.</RevealText></p>
          <h1 id="home-title"><RevealText keepLines>Queue up with a campus community built to play</RevealText><RevealUnit as="span" className="home-title-rule"><span aria-hidden="true" /></RevealUnit></h1>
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

        <RevealUnit className="arena-reveal"><div className="home-arena">
          <div className="arena-orbit arena-orbit-outer" />
          <div className="arena-orbit arena-orbit-inner" />
          <div className="arena-core">
            <Gamepad2 size={54} strokeWidth={1.5} />
            <strong>CampusGG</strong>
            <span>Find your next team</span>
          </div>
          <span className="arena-node arena-node-one" />
          <span className="arena-node arena-node-two" />
          <span className="arena-node arena-node-three" />
        </div></RevealUnit>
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
