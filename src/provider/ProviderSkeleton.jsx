import '../vendor/VendorChrome.css'

function ProviderSkeleton({ rows = 4, cards = 0 }) {
  return (
    <div className="vsk" aria-busy="true" aria-live="polite">
      {cards > 0 ? (
        <div className="vsk-cards">
          {Array.from({ length: cards }).map((_, i) => (
            <div key={i} className="vsk-card skeleton" />
          ))}
        </div>
      ) : null}
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="vsk-row skeleton" style={{ width: `${92 - (i % 3) * 12}%` }} />
      ))}
    </div>
  )
}

export default ProviderSkeleton
