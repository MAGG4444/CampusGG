import { useLayoutEffect } from 'react'

export function useStickyBackground(headerRef) {
  useLayoutEffect(() => {
    const header = headerRef.current
    const shell = header?.closest?.('.app-shell')
    if (!shell) return

    let frame = 0
    const update = () => {
      const outer = shell.getBoundingClientRect()
      const inner = header.getBoundingClientRect()
      header.style.setProperty('--sticky-background-size', `${outer.width}px ${outer.height}px`)
      header.style.setProperty('--sticky-background-position', `${outer.left - inner.left}px ${outer.top - inner.top}px`)
    }
    const schedule = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        update()
      })
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(shell)
    observer?.observe(header)
    return () => {
      observer?.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [headerRef])
}
