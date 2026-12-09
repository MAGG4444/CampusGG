let active
export function inkNavigate(event, navigate) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    Promise.resolve(navigate(event.currentTarget.pathname, { flushSync: true })).then(() => {
      document.getElementById('main-content')?.focus({ preventScroll: true })
    })
    return
  }
  active?.skipTransition()
  const link = event.currentTarget
  const rect = link.getBoundingClientRect()
  const x = event.detail ? event.clientX : rect.left + rect.width / 2
  const y = event.detail ? event.clientY : rect.top + rect.height / 2
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 24
  const root = document.documentElement
  root.style.setProperty('--ink-center', x + 'px ' + y + 'px')
  root.style.setProperty('--ink-radius', radius + 'px')
  root.classList.add('ink-route')
  const transition = document.startViewTransition(async () => {
    await navigate(link.pathname, { flushSync: true })
    document.getElementById('main-content')?.focus({ preventScroll: true })
  })
  active = transition
  const stop = () => transition.skipTransition()
  window.addEventListener('popstate', stop)
  transition.finished.finally(() => {
    window.removeEventListener('popstate', stop)
    if (active !== transition) return
    active = undefined
    root.classList.remove('ink-route')
    root.style.removeProperty('--ink-center')
    root.style.removeProperty('--ink-radius')
  })
}
