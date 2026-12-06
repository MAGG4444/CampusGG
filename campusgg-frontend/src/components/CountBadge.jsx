import { useLayoutEffect, useRef } from 'react'

// Sample the unit-mass spring with stiffness 320 and damping 12.
function springScale(start, t) {
  const frequency = Math.sqrt(320 - 36)
  return 1 + (start - 1) * Math.exp(-6 * t) * (Math.cos(frequency * t) + 6 / frequency * Math.sin(frequency * t))
}

export default function CountBadge({ count, className, hidden, cap = Infinity }) {
  const ref = useRef(null)
  const previous = useRef(count)
  useLayoutEffect(() => {
    const old = previous.current
    previous.current = count
    if (!ref.current || old == null || old === count || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const frames = Array.from({ length: 51 }, (_, i) => ({ scale: String(i === 50 ? 1 : springScale(old ? 1.2 : 0, i / 50)) }))
    if (old) frames.unshift({ scale: '1' })
    const animation = ref.current.animate(frames, 1000)
    return () => animation.cancel()
  }, [count])
  return count > 0 && !hidden ? <span ref={ref} className={className} aria-hidden="true">{count > cap ? cap + '+' : count}</span> : null
}
