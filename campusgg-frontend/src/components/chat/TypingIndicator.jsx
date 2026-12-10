export default function TypingIndicator({ label = '', showLabel = false }) {
  return (
    <div className="dm-typing" data-active={Boolean(label)} aria-hidden={!label}>
      <span className={showLabel ? undefined : 'sr-only'}>{label}</span>
      <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
    </div>
  )
}
