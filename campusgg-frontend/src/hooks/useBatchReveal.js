import { useLayoutEffect, useRef } from 'react'

// IDs survive polling, reordering, and temporary removal by a feed filter.
export function useBatchReveal({ replayOnRemount = false, skipFirstBatch = false } = {}) {
  const list = useRef(null)
  const seen = useRef(replayOnRemount ? new WeakSet() : new Set())
  const skip = useRef(skipFirstBatch)
  useLayoutEffect(() => {
    if (!list.current?.children?.length) return
    let batchIndex = 0
    for (const item of list.current.children) {
      const id = item.dataset.revealId
      const key = replayOnRemount ? item : id
      if (id == null || seen.current.has(key)) continue
      seen.current.add(key)
      if (skip.current) continue
      item.style.setProperty('--reveal-delay', Math.min(batchIndex++, 5) * 50 + 'ms')
      item.classList.add('feed-item-enter')
    }
    skip.current = false
  })
  return list
}
