import { useId, useMemo, useState } from 'react'

function smoothPath(points) {
  if (!points.length) return ''
  if (points.length === 1) return `M${points[0].x} ${points[0].y}`
  let d = `M${points[0].x} ${points[0].y}`
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i === 0 ? i : i - 1]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] || p2
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = p1.y + (p2.y - p0.y) / 6
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = p2.y - (p3.y - p1.y) / 6
    d += ` C${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`
  }
  return d
}

function nearestIndex(points, svgX) {
  let best = 0
  let bestDist = Infinity
  points.forEach((p, i) => {
    const dist = Math.abs(p.x - svgX)
    if (dist < bestDist) {
      bestDist = dist
      best = i
    }
  })
  return best
}

/**
 * @param {{
 *  series: Array<{ label: string, value: number, tipLabel?: string, detail?: React.ReactNode }>,
 *  formatValue?: (n: number) => string,
 *  metric?: string,
 *  totalLabel?: string,
 *  avgLabel?: string,
 *  peakLabel?: string,
 *  ariaLabel?: string,
 * }} props
 */
export default function SmoothAreaChart({
  series,
  formatValue = (n) => String(n),
  metric,
  totalLabel = 'Total',
  avgLabel = 'Average',
  peakLabel = 'Peak',
  ariaLabel,
}) {
  const reactId = useId().replace(/:/g, '')
  const fillId = `sa-fill-${reactId}`
  const glowId = `sa-glow-${reactId}`
  const [active, setActive] = useState(null)
  const list = useMemo(() => (Array.isArray(series) ? series : []), [series])

  const width = 720
  const height = 240
  const padX = 28
  const padTop = 28
  const padBottom = 40
  const chartH = height - padTop - padBottom
  const max = Math.max(...list.map((d) => Number(d.value) || 0), 1)

  const points = list.map((d, i) => {
    const x = padX + (list.length <= 1 ? 0 : (i / (list.length - 1)) * (width - padX * 2))
    const y = padTop + chartH - ((Number(d.value) || 0) / max) * chartH
    return { ...d, x, y, value: Number(d.value) || 0 }
  })

  const line = smoothPath(points)
  const area = points.length
    ? `${line} L${points.at(-1).x} ${padTop + chartH} L${points[0].x} ${padTop + chartH} Z`
    : ''
  const tip = active != null ? points[active] : null
  const labelStep = list.length > 16 ? 3 : list.length > 10 ? 2 : 1
  const total = list.reduce((s, d) => s + (Number(d.value) || 0), 0)
  const avg = list.length ? total / list.length : 0
  const peak = list.reduce(
    (best, d) => ((Number(d.value) || 0) > (Number(best.value) || 0) ? d : best),
    list[0] || { value: 0 },
  )

  function onMove(e) {
    if (!points.length) return
    const rect = e.currentTarget.getBoundingClientRect()
    const svgX = ((e.clientX - rect.left) / rect.width) * width
    setActive(nearestIndex(points, svgX))
  }

  if (!points.length) return null

  return (
    <div className="sa-shell">
      <div className="sa-stats">
        <div>
          <span className="label">{totalLabel}</span>
          <strong>{formatValue(tip ? tip.value : total)}</strong>
        </div>
        <div>
          <span className="label">{avgLabel}</span>
          <strong>{formatValue(Math.round(avg * 10) / 10)}</strong>
        </div>
        <div>
          <span className="label">{peakLabel}</span>
          <strong>{formatValue(peak?.value ?? 0)}</strong>
        </div>
      </div>

      <div className="sa-wrap" onMouseMove={onMove} onMouseLeave={() => setActive(null)}>
        <svg
          className="sa-chart"
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={ariaLabel || metric || 'Chart'}
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--sky)" stopOpacity="0.42" />
              <stop offset="55%" stopColor="var(--sky)" stopOpacity="0.12" />
              <stop offset="100%" stopColor="var(--sky)" stopOpacity="0" />
            </linearGradient>
            <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {[0.25, 0.5, 0.75, 1].map((f) => {
            const y = padTop + chartH - f * chartH
            return (
              <line
                key={f}
                x1={padX}
                x2={width - padX}
                y1={y}
                y2={y}
                className="sa-grid"
              />
            )
          })}

          <path d={area} fill={`url(#${fillId})`} />
          <path d={line} className="sa-line" filter={`url(#${glowId})`} />

          {tip ? (
            <line
              x1={tip.x}
              x2={tip.x}
              y1={padTop}
              y2={padTop + chartH}
              className="sa-guide"
            />
          ) : null}

          {points.map((p, i) => (
            <g key={`${p.label}-${i}`}>
              {i % labelStep === 0 ? (
                <text
                  x={p.x}
                  y={height - 12}
                  textAnchor="middle"
                  className={`sa-label${active === i ? ' is-active' : ''}`}
                >
                  {p.label}
                </text>
              ) : null}
              <circle cx={p.x} cy={p.y} r={active === i ? 6 : 0} className="sa-dot" />
              {active === i ? <circle cx={p.x} cy={p.y} r="11" className="sa-ring" /> : null}
            </g>
          ))}
        </svg>

        {tip ? (
          <div
            className="sa-tip"
            role="tooltip"
            style={{
              left: `${(tip.x / width) * 100}%`,
              top: `${(tip.y / height) * 100}%`,
            }}
          >
            <strong>{tip.tipLabel || tip.label}</strong>
            <p className="sa-tip-total">
              <b>{formatValue(tip.value)}</b>
              {metric ? <span>{metric}</span> : null}
            </p>
            {tip.detail ? <div className="sa-tip-detail">{tip.detail}</div> : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}
