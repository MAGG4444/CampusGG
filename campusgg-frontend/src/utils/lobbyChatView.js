export const NEAR_BOTTOM_PX = 64
export const MESSAGE_GROUP_WINDOW_MS = 5 * 60 * 1000

export function isNearBottom(element) {
  return element.scrollHeight - element.scrollTop - element.clientHeight <= NEAR_BOTTOM_PX
}

export function newMessageIds(previousIds, messages) {
  return [...new Set(messages.filter((message) => !previousIds.has(message.id)).map((message) => message.id))]
}

export function uniqueMessages(messages) {
  const seen = new Set()
  return messages.filter((message) => {
    if (seen.has(message.id)) return false
    seen.add(message.id)
    return true
  })
}

export function isGroupedMessage(previous, current) {
  if (!previous || previous.sender.id !== current.sender.id) return false
  const difference = Date.parse(current.createdAt) - Date.parse(previous.createdAt)
  return Number.isFinite(difference) && difference >= 0 && difference <= MESSAGE_GROUP_WINDOW_MS
}

export function shouldSendOnKey(event) {
  return event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229
}

// Leave the divider's space in the log so fading it cannot move the reading position.
export function observeUnreadDivider(history, divider, onViewed) {
  if (!history || !divider || typeof IntersectionObserver === 'undefined') return
  let timer
  let intersecting = false
  function update() {
    clearTimeout(timer)
    if (intersecting && document.visibilityState === 'visible') {
      timer = setTimeout(() => {
        onViewed?.()
        divider.dataset.read = 'true'
        divider.setAttribute('aria-hidden', 'true')
        observer.disconnect()
        document.removeEventListener('visibilitychange', update)
      }, 2000)
    }
  }
  const observer = new IntersectionObserver(([entry]) => {
    intersecting = entry.isIntersecting
    update()
  }, { root: history })
  observer.observe(divider)
  document.addEventListener('visibilitychange', update)
  return () => { clearTimeout(timer); observer.disconnect(); document.removeEventListener('visibilitychange', update) }
}
