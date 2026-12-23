export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function formatCompact(value: number): string {
  const sign = value < 0 ? '-' : ''
  const n = Math.abs(value)
  if (n >= 1_000_000_000) return `${sign}${trimDecimal(n / 1_000_000_000)}B`
  if (n >= 1_000_000) return `${sign}${trimDecimal(n / 1_000_000)}M`
  if (n >= 10_000) return `${sign}${trimDecimal(n / 1_000)}K`
  return `${sign}${Math.round(n).toLocaleString('en-US')}`
}

export function formatInt(value: number): string {
  return Math.round(value).toLocaleString('en-US')
}

export function formatMoney(value: number, digits = 2): string {
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function formatDaily(value: number): string {
  if (value >= 1000 && value % 1000 === 0) return `$${value / 1000}k/day`
  if (value >= 1000) return `$${(value / 1000).toFixed(1).replace(/\.0$/, '')}k/day`
  return `$${Math.round(value)}/day`
}

export function parseAmount(raw: string): number | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[$,\s]/g, '')
    .replace(/\/day$/, '')
    .replace(/usd$/, '')
  if (!cleaned) return null
  const match = cleaned.match(/^(\d+(?:\.\d+)?)(k|m|b)?$/)
  if (!match) return null
  const base = Number(match[1])
  if (!Number.isFinite(base)) return null
  const suffix = match[2]
  const mult = suffix === 'k' ? 1_000 : suffix === 'm' ? 1_000_000 : suffix === 'b' ? 1_000_000_000 : 1
  return base * mult
}

function trimDecimal(value: number): string {
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
  return value.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d)0$/, '$1')
}

export function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1)
  return 1 - (1 - x) ** 3
}
