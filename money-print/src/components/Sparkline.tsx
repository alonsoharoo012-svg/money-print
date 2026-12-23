export function Sparkline({
  points,
  tone = 'ice',
}: {
  points: number[]
  tone?: 'ice' | 'mint' | 'peach'
}) {
  const width = 320
  const height = 72
  const pad = 8
  const series = points.length >= 2 ? points : [0, 0]
  const min = Math.min(...series)
  const max = Math.max(...series)
  const span = max - min || 1

  const coords = series.map((point, index) => {
    const x = pad + (index / (series.length - 1)) * (width - pad * 2)
    const y = height - pad - ((point - min) / span) * (height - pad * 2)
    return [x, y] as const
  })

  const line = coords.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')
  const area = `${line} L${coords[coords.length - 1][0].toFixed(2)} ${height - pad} L${coords[0][0].toFixed(2)} ${height - pad} Z`
  const stroke = tone === 'mint' ? '#7dffa8' : tone === 'peach' ? '#f0c9a0' : '#c9dcff'
  const fillId = `spark-${tone}`
  const last = coords[coords.length - 1]

  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Gráfica en vivo">
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.32" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="spark-area" d={area} fill={`url(#${fillId})`} />
      <path className="spark-line" d={line} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle className="spark-dot" cx={last[0]} cy={last[1]} r="3.4" fill={stroke} />
    </svg>
  )
}
