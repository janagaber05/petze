import './PetzeLogo.css'

function PetzeLogo({ size = 64, showWordmark = true, className = '' }) {
  return (
    <div className={`petze-logo ${className}`.trim()} style={{ '--petze-logo-size': `${size}px` }}>
      <svg className="petze-logo-mark" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="var(--navy)" />
        <ellipse cx="22" cy="22" rx="6" ry="8" fill="var(--sky)" />
        <ellipse cx="42" cy="22" rx="6" ry="8" fill="var(--sky)" />
        <ellipse cx="16" cy="34" rx="5" ry="7" fill="var(--sky)" />
        <ellipse cx="48" cy="34" rx="5" ry="7" fill="var(--sky)" />
        <ellipse cx="32" cy="38" rx="10" ry="9" fill="var(--sky)" />
      </svg>
      {showWordmark ? <span className="petze-logo-word">Petze</span> : null}
    </div>
  )
}

export default PetzeLogo
