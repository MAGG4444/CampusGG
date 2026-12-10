const enabled = matchMedia('(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)')
const glow = document.createElement('div')
glow.className = 'pointer-glow'
glow.setAttribute('aria-hidden', 'true')

let listeners
let frame = 0
let x = 0
let y = 0

function hide() {
  cancelAnimationFrame(frame)
  frame = 0
  glow.removeAttribute('data-active')
}

function track(event) {
  if (event.pointerType !== 'mouse') {
    hide()
    return
  }
  x = event.clientX
  y = event.clientY
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    glow.style.transform = `translate3d(${x}px, ${y}px, 0)`
    glow.toggleAttribute('data-active', true)
  })
}

function syncInputMode() {
  listeners?.abort()
  hide()
  if (!enabled.matches) {
    glow.remove()
    return
  }
  document.body.append(glow)
  listeners = new AbortController()
  const options = { passive: true, capture: true, signal: listeners.signal }
  document.addEventListener('pointermove', track, options)
  document.addEventListener('pointerdown', track, options)
  document.addEventListener('pointerout', event => {
    if (!event.relatedTarget) hide()
  }, options)
  document.addEventListener('pointercancel', hide, options)
  document.addEventListener('keydown', hide, options)
  document.addEventListener('visibilitychange', hide, options)
  window.addEventListener('blur', hide, { signal: listeners.signal })
}

enabled.addEventListener('change', syncInputMode)
syncInputMode()
