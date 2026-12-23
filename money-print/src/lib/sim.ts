export const LIKE_RATE = 0.042
export const DEFAULT_RPM = 10

export const VIEW_PRESETS = [10_000_000, 20_000_000, 40_000_000, 50_000_000]
export const LIKE_PRESETS = [800_000, 1_000_000, 2_000_000]
export const SUB_PRESETS = [10_000, 200_000, 500_000]
export const PRINT_VIEW_PRESETS = [1_000, 5_000, 10_000, 50_000]

export const RPM_PRESETS = [
  { id: 'shorts', label: 'Shorts', rpm: 0.2 },
  { id: 'standard', label: 'Estándar', rpm: 10 },
  { id: 'finance', label: 'Finanzas/Tech', rpm: 12 },
] as const

export type Speed = 1 | 10 | 100

export function revenueFromViews(views: number, rpm: number): number {
  return (views / 1000) * rpm
}

export function freeDuration(speed: Speed): number {
  if (speed === 100) return 0.55
  if (speed === 10) return 1.6
  return 8
}

export function monetizeDuration(speed: Speed): number {
  if (speed === 100) return 0.7
  if (speed === 10) return 2.2
  return 7.5
}
