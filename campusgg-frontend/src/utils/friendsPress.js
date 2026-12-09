// Delegate to native controls so pointer, keyboard, and portal interactions keep their normal activation.
const control = target => target?.closest?.('button, summary, a.discovery-link')

function press(event) {
  const button = control(event.target)
  if (!button || button.matches(':disabled, [aria-disabled="true"], [data-endorsement], [data-follow-button]')) return
  button.dataset.friendsPress = 'down'
}

function release(event) {
  const button = control(event.target)
  if (button?.dataset.friendsPress === 'down') button.dataset.friendsPress = 'up'
}

export const friendsPress = {
  onPointerDownCapture(event) { if (event.button === 0) press(event) },
  onPointerUpCapture: release,
  onPointerCancelCapture: release,
  onLostPointerCapture: release,
  onPointerOutCapture(event) {
    if (!control(event.target)?.contains(event.relatedTarget instanceof Node ? event.relatedTarget : null)) release(event)
  },
  onKeyDownCapture(event) {
    if (event.key === 'Enter' || (event.key === ' ' && control(event.target)?.matches('button, summary'))) press(event)
    if (event.key === 'Escape') release(event)
  },
  onKeyUpCapture: release,
  onBlurCapture: release,
}
