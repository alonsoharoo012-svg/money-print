export type EngineSession = {
  status: 'ok' | 'err'
  ip: string
  watch_ms: number
  ts: number
}

export type EngineStatus = {
  running: boolean
  done: boolean
  pid: number | null
  videoId: string
  target: number
  views: number
  rate: number
  rpm: number
  entregadas: number
  errores: number
  total: number
  tasa: number
  proxies: { exists: boolean; count: number }
  warp: boolean
  warning: boolean
  recent: EngineSession[]
  exitCode: number | null
  startedAt: number | null
}

export async function fetchStatus(): Promise<EngineStatus> {
  const res = await fetch('/api/status')
  if (!res.ok) throw new Error(`status ${res.status}`)
  return (await res.json()) as EngineStatus
}

export async function armEngine(payload: { videoId: string; views: number; rate: number; rpm: number }): Promise<EngineStatus> {
  const res = await fetch('/api/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error(`run ${res.status}`)
  return (await res.json()) as EngineStatus
}

export async function stopEngine(): Promise<EngineStatus> {
  const res = await fetch('/api/stop', { method: 'POST' })
  if (!res.ok) throw new Error(`stop ${res.status}`)
  return (await res.json()) as EngineStatus
}
