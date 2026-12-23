export function Ring({
  value,
  max,
  label,
  caption,
}: {
  value: number
  max: number
  label: string
  caption: string
}) {
  const radius = 36
  const circumference = 2 * Math.PI * radius
  const pct = max <= 0 ? 0 : Math.min(1, value / max)
  const offset = circumference * (1 - pct)

  return (
    <div className={`ring-card ${pct >= 1 ? 'is-complete' : ''}`}>
      <svg viewBox="0 0 88 88" className="progress-ring" aria-hidden="true">
        <circle cx="44" cy="44" r={radius} className="ring-track" />
        <circle
          cx="44"
          cy="44"
          r={radius}
          className="ring-value"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="ring-copy">
        <strong className="tabular">{label}</strong>
        <span>{caption}</span>
        <em className="tabular">{Math.round(pct * 100)}%</em>
      </div>
    </div>
  )
}
