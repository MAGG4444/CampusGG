export function onPageReturn(revalidate) {
  if (typeof window === 'undefined') return undefined
  const visible = () => { if (document.visibilityState === 'visible') revalidate() }
  window.addEventListener('focus', revalidate)
  window.addEventListener('online', revalidate)
  document.addEventListener('visibilitychange', visible)
  return () => {
    window.removeEventListener('focus', revalidate)
    window.removeEventListener('online', revalidate)
    document.removeEventListener('visibilitychange', visible)
  }
}
