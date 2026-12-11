import { Diamond, Flag, Pause, Play, RotateCcw, Trophy, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { getTheme, subscribeTheme } from '../../utils/theme.js'
import { createChaseGame } from './chaseGame.js'
import './CampusChase.css'

const WIDTH = 440
const HEIGHT = 360
const RUNNER_WIDTH = 15
const PORTAL = [220, 157]
const ENTRY_MS = 720
const EXIT_MS = 350
const LEVEL_CLEAR_MS = 2000
const movementKeys = {
  ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R',
  w: 'U', s: 'D', a: 'L', d: 'R',
}

function smooth(value) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

function mix(from, to, t) {
  return from + (to - from) * t
}

function entryPose(origin, spawn, t) {
  const flight = smooth((t - 0.07) / 0.5)
  const settle = smooth((t - 0.57) / 0.43)
  const center = [mix(PORTAL[0], spawn[0], settle), mix(PORTAL[1], spawn[1], settle)]
  return {
    x: mix(origin.x, center[0], flight),
    y: mix(origin.y, center[1], flight) - 22 * Math.sin(flight * Math.PI),
    width: mix(origin.width, RUNNER_WIDTH, flight),
    angle: origin.angle * (1 - flight),
    center,
    zoom: mix(1.12, 1, settle),
    reveal: smooth((t - 0.22) / 0.76),
  }
}

function exitPose(start, origin, t) {
  const flight = smooth(t)
  return {
    x: mix(start.x, origin.x, flight),
    y: mix(start.y, origin.y, flight) - 12 * Math.sin(flight * Math.PI),
    width: mix(start.width, origin.width, flight),
    angle: mix(start.angle, origin.angle, flight),
    center: start.center,
    zoom: start.zoom,
    reveal: start.reveal * (1 - smooth(t / 0.9)),
  }
}

function drawFlight(ctx, game, backdrop, pose, theme) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT)
  if (pose.reveal > 0) {
    const [cx, cy] = pose.center
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, 6 + 530 * pose.reveal, 0, Math.PI * 2)
    ctx.clip()
    ctx.globalAlpha = pose.reveal
    ctx.translate(cx, cy)
    ctx.scale(pose.zoom, pose.zoom)
    ctx.translate(-game.spawn[0], -game.spawn[1])
    game.drawField(ctx, backdrop, theme)
    ctx.restore()
  }
  game.drawAvatar(ctx, pose.x, pose.y, pose.width, pose.angle * Math.PI / 180)
}

export default function CampusChase({ skin, origin, getReturnOrigin, onStageChange, onExit }) {
  const board = useRef(null)
  const canvas = useRef(null)
  const retry = useRef(null)
  const controls = useRef(null)
  const callbacks = useRef(null)
  const [view, setView] = useState({ stage: 'entering', phase: 'ready', paused: false, level: 1, collected: 0, total: 0 })
  useLayoutEffect(() => {
    callbacks.current = { getReturnOrigin, onStageChange, onExit }
  }, [getReturnOrigin, onStageChange, onExit])

  useLayoutEffect(() => {
    const element = board.current
    const surface = canvas.current
    const ctx = surface.getContext('2d')
    const backdrop = document.createElement('canvas')
    const game = createChaseGame(skin)
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let stage = 'entering'
    let paused = false
    let visible = true
    let disposed = false
    let elapsed = 0
    let levelClearTime = 0
    let backdropLevel
    let backdropTheme
    let lastFrame = null
    let frame = 0
    let returnStart
    let returnTarget
    let publishedView

    function publish() {
      const { phase, level, collected, total } = game.status
      if (publishedView && publishedView.stage === stage && publishedView.phase === phase
        && publishedView.level === level && publishedView.collected === collected && publishedView.paused === paused) return
      publishedView = { stage, phase, level, paused, collected, total }
      setView(publishedView)
    }

    function currentPose() {
      if (stage === 'entering') return entryPose(origin, game.spawn, Math.min(elapsed / ENTRY_MS, 1))
      if (stage === 'leaving') return exitPose(returnStart, returnTarget, Math.min(elapsed / EXIT_MS, 1))
      const [x, y] = game.position
      return { x, y, width: RUNNER_WIDTH, angle: 0, center: game.spawn, zoom: 1, reveal: 1 }
    }

    function paint() {
      if (stage === 'playing') game.draw(ctx, backdrop, backdropTheme)
      else drawFlight(ctx, game, backdrop, currentPose(), backdropTheme)
    }

    function needsFrame() {
      return stage !== 'playing' || (!paused && ['active', 'cleared'].includes(game.status.phase))
    }

    function schedule() {
      if (!disposed && !frame && visible && !document.hidden && needsFrame()) {
        frame = requestAnimationFrame(tick)
      }
    }

    function stopClock() {
      cancelAnimationFrame(frame)
      frame = 0
      lastFrame = null
    }

    function tick(now) {
      frame = 0
      if (disposed || !visible || document.hidden) return
      const dt = lastFrame === null ? 0 : Math.min(80, now - lastFrame)
      lastFrame = now
      if (stage === 'playing') {
        if (!paused && game.status.phase === 'cleared') {
          levelClearTime += dt
          if (levelClearTime >= LEVEL_CLEAR_MS) {
            levelClearTime = 0
            game.nextLevel()
            resize()
            game.start()
          }
        } else if (!paused) {
          game.step(dt / 1000)
        }
      } else {
        const duration = stage === 'entering' ? ENTRY_MS : EXIT_MS
        elapsed = motion.matches ? duration : elapsed + dt
        if (elapsed >= duration && stage === 'leaving') {
          callbacks.current.onExit()
          return
        }
        if (elapsed >= duration) {
          stage = 'playing'
          game.start()
          paused = !element.contains(document.activeElement)
          callbacks.current.onStageChange('playing')
        }
      }
      paint()
      publish()
      if (needsFrame()) schedule()
      else lastFrame = null
    }

    function resize() {
      const rect = surface.getBoundingClientRect()
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const width = Math.max(1, Math.round(rect.width * ratio))
      const height = Math.max(1, Math.round(rect.height * ratio))
      const theme = getTheme()
      if (surface.width !== width || surface.height !== height || backdropLevel !== game.status.level || backdropTheme !== theme) {
        backdropLevel = game.status.level
        backdropTheme = theme
        surface.width = backdrop.width = width
        surface.height = backdrop.height = height
        const map = backdrop.getContext('2d')
        map.setTransform(width / WIDTH, 0, 0, height / HEIGHT, 0, 0)
        game.drawBackdrop(map, rect.width, theme)
      }
      ctx.setTransform(width / WIDTH, 0, 0, height / HEIGHT, 0, 0)
      paint()
    }

    function canPlay() {
      return stage === 'playing' && !paused && game.status.phase === 'active'
    }

    function changePause(value) {
      if (stage !== 'playing' || !['active', 'cleared'].includes(game.status.phase) || paused === value) return
      paused = value
      stopClock()
      publish()
      schedule()
    }

    function visibilityChanged() {
      if (!visible || document.hidden) {
        stopClock()
        changePause(true)
      } else {
        schedule()
      }
    }

    controls.current = {
      steer(direction) {
        if (!canPlay()) return
        game.steer(direction)
        publish()
        schedule()
      },
      target(event) {
        if (!canPlay()) return
        const rect = surface.getBoundingClientRect()
        game.target((event.clientX - rect.left) * WIDTH / rect.width, (event.clientY - rect.top) * HEIGHT / rect.height)
        element.focus({ preventScroll: true })
        publish()
        schedule()
      },
      leave() {
        if (stage === 'leaving') return
        returnStart = currentPose()
        returnTarget = callbacks.current.getReturnOrigin?.() ?? origin
        stage = 'leaving'
        elapsed = 0
        stopClock()
        callbacks.current.onStageChange('leaving')
        publish()
        schedule()
      },
      togglePause: () => changePause(!paused),
      pause: () => changePause(true),
      restart() {
        game.reset()
        levelClearTime = 0
        game.start()
        paused = false
        stopClock()
        element.focus({ preventScroll: true })
        publish()
        resize()
        schedule()
      },
    }

    callbacks.current.onStageChange('entering')
    resize()
    element.focus({ preventScroll: true })
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(surface)
    const unsubscribeTheme = subscribeTheme(resize)
    const intersection = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      visibilityChanged()
    })
    intersection?.observe(element)
    document.addEventListener('visibilitychange', visibilityChanged)
    schedule()
    return () => {
      disposed = true
      stopClock()
      resizeObserver.disconnect()
      unsubscribeTheme()
      intersection?.disconnect()
      document.removeEventListener('visibilitychange', visibilityChanged)
      controls.current = null
    }
  }, [skin, origin])

  const won = view.phase === 'won'
  const finished = view.phase === 'lost' || won
  const cleared = view.phase === 'cleared'
  const playing = view.stage === 'playing'
  useLayoutEffect(() => {
    if (finished && playing) retry.current?.focus({ preventScroll: true })
  }, [finished, playing])

  function handleKey(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
    if (!movementKeys[key] && key !== 'Escape' && key !== 'p') return
    event.preventDefault()
    if (event.repeat) return
    if (key === 'Escape') controls.current?.leave()
    else if (key === 'p') controls.current?.togglePause()
    else controls.current?.steer(movementKeys[key])
  }

  return (
    <div className="campus-chase" ref={board} tabIndex={-1} role="group" aria-label="Campus Chase game"
      data-stage={view.stage} data-round={view.phase} data-level={view.level} onKeyDown={handleKey}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) controls.current?.pause() }}>
      <canvas ref={canvas} className="campus-chase-map" width={WIDTH} height={HEIGHT}
        role="img" aria-label={`Purdue campus maze, level ${view.level} of 3. Collect the gold dots, avoid ${view.level === 1 ? 'the patrol' : `all ${view.level} patrols`}, and return to the star at the Bell Tower.`}
        onClick={event => controls.current?.target(event)} />
      {playing && (
        <div className="campus-chase-score" aria-label={`Level ${view.level} of 3. ${view.collected} of ${view.total} gold dots collected`}>
          <span className="campus-chase-level">Level {view.level}/3</span>
          <Diamond size={13} fill="currentColor" aria-hidden="true" />
          <span>{view.collected} / {view.total}</span>
        </div>
      )}
      {playing && !finished && (
        <button type="button" className="campus-chase-control campus-chase-pause"
          aria-label={view.paused ? 'Resume game' : 'Pause game'} onClick={() => controls.current?.togglePause()}>
          {view.paused ? <Play size={16} /> : <Pause size={16} />}
          <span>{view.paused ? 'Resume' : 'Pause'}</span>
        </button>
      )}
      {view.stage !== 'leaving' && (
        <button type="button" className="campus-chase-control campus-chase-exit" aria-label="Exit game"
          onClick={() => controls.current?.leave()}>
          <X size={16} aria-hidden="true" /><span>Exit</span>
        </button>
      )}
      {playing && (finished || cleared || view.paused) && (
        <div className="campus-chase-result">
          {won && <>
            <div className="campus-chase-fireworks" aria-hidden="true"><i /><i /><i /><i /></div>
            <Trophy className="campus-chase-trophy" aria-hidden="true" />
          </>}
          {cleared && !view.paused && <Flag className="campus-chase-flag" aria-hidden="true" />}
          <strong role="status">{view.paused ? 'Paused' : won ? 'You won!' : cleared ? `Level ${view.level} clear!` : 'Caught by the patrol'}</strong>
          {cleared && !view.paused && <span>Up next · Level {view.level + 1} · {view.level + 1} patrols</span>}
          {finished && <>
            <span>{won ? 'All 3 campus levels cleared.' : `${view.collected} of ${view.total} dots collected`}</span>
            <button className="campus-chase-retry" ref={retry} type="button" onClick={() => controls.current?.restart()}>
              <RotateCcw size={15} aria-hidden="true" /> {won ? 'Play again' : `Retry level ${view.level}`}
            </button>
          </>}
        </div>
      )}
      {playing && (
        <div className="campus-chase-footer">
          <span role="status" className="campus-chase-hint">
            {finished || cleared || view.paused ? '' : view.collected === 0 ? <><span className="campus-chase-full-hint">Use arrow keys or </span>tap a dot to move</> :
              view.collected === view.total ? 'Return to the star' : 'Dodge the patrol'}
          </span>
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer"
            aria-label="Map data © OpenStreetMap contributors">© OpenStreetMap<span className="campus-chase-credit-detail"> contributors</span></a>
        </div>
      )}
    </div>
  )
}
