import { Select } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'
import './ForumSelect.css'

export default function ForumSelect({
  id, label, value, onValueChange, options, placeholder, placeholderIcon,
  disabled, required, invalid, describedBy, ref, portalContainer, align = 'start', className = '',
}) {
  const selected = value ? options.find(option => option.value === value) : null

  return (
    <Select.Root value={selected?.value ?? null} items={options}
      onValueChange={next => onValueChange(next ?? '')}
      disabled={disabled} required={required} modal={false}>
      <Select.Trigger ref={ref} id={id} aria-label={label} aria-invalid={invalid || undefined}
        aria-describedby={describedBy} className={`forum-select-trigger ${className}`.trim()}>
        <span className="forum-select-icon" aria-hidden="true">{selected?.icon ?? placeholderIcon}</span>
        <Select.Value className="forum-select-value" placeholder={placeholder} />
        <Select.Icon className="forum-select-chevron"><ChevronDown size={15} aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal container={portalContainer}>
        <Select.Positioner className="forum-select-positioner" alignItemWithTrigger={false}
          positionMethod={portalContainer ? 'fixed' : undefined}
          align={align} sideOffset={6} collisionPadding={8}>
          <Select.Popup className="forum-select-popup">
            <Select.List aria-label={label} className="forum-select-list">
              {options.map(option => (
                <Select.Item key={option.value} value={option.value} label={option.label} className="forum-select-option">
                  <span className="forum-select-icon" aria-hidden="true">{option.icon}</span>
                  <Select.ItemText>{option.label}</Select.ItemText>
                  <Select.ItemIndicator className="forum-select-check"><Check size={16} aria-hidden="true" /></Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  )
}
