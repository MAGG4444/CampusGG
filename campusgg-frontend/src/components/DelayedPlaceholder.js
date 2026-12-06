import { cloneElement, useEffect, useState } from 'react'

export default function DelayedPlaceholder({ children, reserveSpace = false }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 180)
    return () => clearTimeout(timer)
  }, [])
  if (!visible && reserveSpace) {
    return cloneElement(children, { 'data-placeholder-pending': true })
  }
  return visible ? children : null
}
