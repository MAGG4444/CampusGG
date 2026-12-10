export function revealFriendRows(rows) {
  if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return
  rows.forEach((row, index) => {
    row.animate(
      [{ opacity: 0, translate: '0 8px' }, { opacity: 1, translate: '0 0' }],
      { duration: 240, delay: Math.min(index, 5) * 35, easing: 'ease-out', fill: 'backwards' },
    )
  })
}
