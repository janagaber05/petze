/** Small on/off switch used across admin tables. Uses shared .toggle styles (ui.css). */
export default function AdminToggle({ on, onChange, label, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(on)}
      aria-label={label}
      disabled={disabled}
      className={`toggle${on ? ' on' : ''}`}
      onClick={(e) => {
        e.stopPropagation()
        onChange(!on)
      }}
    >
      <span className="toggle-knob" />
    </button>
  )
}
