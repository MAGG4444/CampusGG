export const idleTimeout = 30 * 60_000
const renewalWindow = idleTimeout + 5 * 60_000

export function tokenClaims(token) {
  const payload = token.split('.')[1]
  return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
}

// Check elapsed wall time even when background tabs or sleeping devices delay timers.
export function watchSessionActivity({
  lastActive, expiresAt, canRenew, record, renew, expire, browser = window, now = Date.now,
}) {
  let timer
  let stopped = false
  let pending = false
  let retryAt = 0

  function check() {
    if (stopped) return false
    const time = now()
    if (time < lastActive + idleTimeout && time < expiresAt()) return true
    stop()
    expire(time >= lastActive + idleTimeout ? 'idle' : 'expired')
    return false
  }

  function schedule() {
    if (!check()) return
    browser.clearTimeout(timer)
    timer = browser.setTimeout(schedule, Math.min(lastActive + idleTimeout, expiresAt()) - now())
  }

  async function activity(event) {
    if (!event.isTrusted || browser.document.hidden || !check()) return
    const time = now()
    lastActive = time
    record(time)
    if (!canRenew || pending || time < retryAt || expiresAt() - time > renewalWindow) return
    pending = true
    try {
      await renew()
    } catch (error) {
      if (stopped) return
      if (error.status === 401 || error.status === 403) {
        stop()
        expire('expired')
      } else {
        retryAt = now() + 10_000
      }
    } finally {
      pending = false
      schedule()
    }
  }

  const inputEvents = ['pointerdown', 'pointermove', 'keydown', 'input', 'wheel']
  function stop() {
    stopped = true
    browser.clearTimeout(timer)
    for (const name of inputEvents) browser.removeEventListener(name, activity, true)
    browser.document.removeEventListener('visibilitychange', schedule)
    browser.removeEventListener('pageshow', schedule)
    browser.removeEventListener('focus', schedule)
  }
  for (const name of inputEvents) browser.addEventListener(name, activity, { capture: true, passive: true })
  browser.document.addEventListener('visibilitychange', schedule)
  browser.addEventListener('pageshow', schedule)
  browser.addEventListener('focus', schedule)
  schedule()
  return stop
}
