import { useEffect, useMemo, useRef, useState } from 'react'
import { AmountField } from './components/AmountField'
import { BottomNav, type Mode } from './components/BottomNav'
import { Celebration } from './components/Celebration'
import { ChannelPicker } from './components/ChannelPicker'
import { Orb } from './components/Orb'
import { Ring } from './components/Ring'
import { Sparkline } from './components/Sparkline'
import { VideoPicker, type VideoTarget } from './components/VideoPicker'
import type { LinkedChannel } from './lib/channel'
import { armEngine, fetchStatus, stopEngine, type EngineStatus } from './lib/engine'
import { clamp, easeOutCubic, formatCompact, formatInt, formatMoney } from './lib/format'
import {
  DEFAULT_RPM,
  LIKE_PRESETS,
  LIKE_RATE,
  PRINT_VIEW_PRESETS,
  RPM_PRESETS,
  SUB_PRESETS,
  VIEW_PRESETS,
  freeDuration,
  monetizeDuration,
  revenueFromViews,
  type Speed,
} from './lib/sim'

type Path = 'long' | 'shorts' | 'both'

export default function App() {
  const [mode, setMode] = useState<Mode>('print')
  const [printing, setPrinting] = useState(false)
  const [channel, setChannel] = useState<LinkedChannel | null>(null)
  const [video, setVideo] = useState<VideoTarget | null>(null)
  const [burst, setBurst] = useState(0)
  const scrollRef = useRef<HTMLDivElement>(null)

  function changeMode(next: Mode) {
    setMode(next)
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="stage">
      <div className="phone">
        <Celebration burst={burst} />
        <div className="phone-scroll" ref={scrollRef}>
          <header className="topbar">
            <div className="brand">
              <strong>MONEY PRINT</strong>
              <span>Creator</span>
            </div>
          </header>

          <div className={`mode-pane ${mode === 'libre' ? 'is-active' : ''}`}>
            <FreeMode channel={channel} onChannel={setChannel} onCelebrate={() => setBurst((value) => value + 1)} />
          </div>
          <div className={`mode-pane ${mode === 'monetiza' ? 'is-active' : ''}`}>
            <MonetizeMode channel={channel} onChannel={setChannel} onCelebrate={() => setBurst((value) => value + 1)} />
          </div>
          <div className={`mode-pane ${mode === 'print' ? 'is-active' : ''}`}>
            <PrintMode
              video={video}
              onVideo={setVideo}
              onRunningChange={setPrinting}
              onCelebrate={() => setBurst((value) => value + 1)}
            />
          </div>
        </div>
        <BottomNav mode={mode} onChange={changeMode} printing={printing} />
      </div>
    </div>
  )
}

function FreeMode({
  channel,
  onChannel,
  onCelebrate,
}: {
  channel: LinkedChannel | null
  onChannel: (channel: LinkedChannel | null) => void
  onCelebrate: () => void
}) {
  const [viewsTarget, setViewsTarget] = useState(10_000_000)
  const [likesTarget, setLikesTarget] = useState(Math.round(10_000_000 * LIKE_RATE))
  const [subsTarget, setSubsTarget] = useState(200_000)
  const [autoLikes, setAutoLikes] = useState(true)
  const [likeRatio, setLikeRatio] = useState(LIKE_RATE)
  const [speed, setSpeed] = useState<Speed>(1)
  const [playing, setPlaying] = useState(false)
  const [paused, setPaused] = useState(false)
  const [views, setViews] = useState(0)
  const [likes, setLikes] = useState(0)
  const [subs, setSubs] = useState(0)
  const [spark, setSpark] = useState<number[]>([0, 0])
  const celebrated = useRef(false)

  const sim = useRef({
    playing: false,
    speed: 1 as Speed,
    startedAt: 0,
    from: { views: 0, likes: 0, subs: 0 },
    to: { views: 10_000_000, likes: Math.round(10_000_000 * LIKE_RATE), subs: 200_000 },
    current: { views: 0, likes: 0, subs: 0 },
  })

  sim.current.to = { views: viewsTarget, likes: likesTarget, subs: subsTarget }
  sim.current.speed = speed

  useEffect(() => {
    let frame = 0
    let lastSpark = 0
    const tick = (now: number) => {
      const state = sim.current
      if (state.playing) {
        const duration = freeDuration(state.speed) * 1000
        const t = easeOutCubic((now - state.startedAt) / duration)
        state.current = {
          views: state.from.views + (state.to.views - state.from.views) * t,
          likes: state.from.likes + (state.to.likes - state.from.likes) * t,
          subs: state.from.subs + (state.to.subs - state.from.subs) * t,
        }
        if (t >= 1) {
          state.playing = false
          state.current = { ...state.to }
          setPlaying(false)
          setPaused(false)
        }
        setViews(state.current.views)
        setLikes(state.current.likes)
        setSubs(state.current.subs)
        if (now - lastSpark > 80) {
          lastSpark = now
          setSpark((prev) => [...prev.slice(-47), state.current.views])
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  function startFromCurrent() {
    const state = sim.current
    const atTarget =
      state.current.views >= viewsTarget &&
      state.current.likes >= likesTarget &&
      state.current.subs >= subsTarget &&
      viewsTarget > 0
    state.from = atTarget ? { views: 0, likes: 0, subs: 0 } : { ...state.current }
    if (atTarget) {
      state.current = { views: 0, likes: 0, subs: 0 }
      setViews(0)
      setLikes(0)
      setSubs(0)
      setSpark([0, 0])
    }
    celebrated.current = false
    state.to = { views: viewsTarget, likes: likesTarget, subs: subsTarget }
    state.startedAt = performance.now()
    state.playing = true
    setPlaying(true)
    setPaused(false)
  }

  function reset() {
    const state = sim.current
    state.playing = false
    state.current = { views: 0, likes: 0, subs: 0 }
    celebrated.current = false
    setPlaying(false)
    setPaused(false)
    setViews(0)
    setLikes(0)
    setSubs(0)
    setSpark([0, 0])
  }

  function updateViews(next: number) {
    const safe = clamp(next, 0, 200_000_000)
    setViewsTarget(safe)
    if (autoLikes) setLikesTarget(Math.round(safe * likeRatio))
  }

  function updateLikes(next: number) {
    const safe = clamp(next, 0, 20_000_000)
    setLikesTarget(safe)
    if (viewsTarget > 0) setLikeRatio(safe / viewsTarget)
  }

  const revenue = revenueFromViews(views, DEFAULT_RPM)
  const done = !playing && views >= viewsTarget && viewsTarget > 0 && views > 0
  const status = playing ? 'Simulating' : done ? 'Synchronized' : paused ? 'Paused' : 'Ready'

  useEffect(() => {
    if (done && !celebrated.current) {
      celebrated.current = true
      onCelebrate()
    }
  }, [done, onCelebrate])

  return (
    <>
      <ModeHeading title="Modo Libre" lead="Ajusta metas y mira cómo suben los contadores." />
      <ChannelPicker channel={channel} onChange={onChannel} />

      <SectionLabel title="Live Output" hint="Contadores en vivo" />
      <section className="hero">
        <div className="hero-top">
          <span className="kicker">{channel ? channel.label : 'Free Mode'}</span>
          <span className={`status-pill ${playing ? 'is-live' : done ? 'is-ok' : ''}`}>
            <i />
            {status}
          </span>
        </div>
        <div className="orb-wrap">
          <Orb tone="peach" state={playing ? (speed === 100 ? 'turbo' : 'live') : 'idle'} />
        </div>
        <div className="hero-metric">
          <div className="label">Vistas</div>
          <div className="value tabular">{formatCompact(views)}</div>
          <p className="sub tabular">Proyección {formatMoney(revenue)}</p>
        </div>
        <div className="hero-actions">
          <button type="button" className="glass-btn" onClick={reset}>
            Reset
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={playing ? 'Pausar' : 'Reproducir'}
            onClick={() => {
              if (playing) {
                sim.current.playing = false
                setPlaying(false)
                setPaused(true)
              } else {
                startFromCurrent()
              }
            }}
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          <button
            type="button"
            className="glass-btn"
            onClick={() => {
              setSpeed(100)
              sim.current.speed = 100
              startFromCurrent()
            }}
          >
            Turbo
          </button>
        </div>
      </section>

      <div className="metric-row">
        <Metric label="Vistas" value={formatCompact(views)} />
        <Metric label="Likes" value={formatCompact(likes)} />
        <Metric label="Subs" value={formatCompact(subs)} />
      </div>

      <button
        type="button"
        className="cta cta-early"
        onClick={() => {
          if (playing) {
            sim.current.playing = false
            setPlaying(false)
            setPaused(true)
          } else {
            startFromCurrent()
          }
        }}
      >
        {playing ? 'Pausar' : paused ? 'Reanudar' : 'Iniciar'}
        <span aria-hidden="true">›</span>
      </button>

      <section className="panel">
        <div className="panel-head">
          <h2>Velocidad</h2>
          <p>RPM ${DEFAULT_RPM.toFixed(2)}</p>
        </div>
        <div className="chips cols-3">
          {(
            [
              [1, '1x'],
              [10, '10x'],
              [100, 'Turbo'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={label}
              type="button"
              className={`chip ${speed === value ? 'is-active' : ''}`}
              onClick={() => setSpeed(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="spark-wrap">
          <Sparkline points={spark} tone="peach" />
        </div>
      </section>

      <SectionLabel title="Targets" hint="Metas de crecimiento" />
      <AmountField
        label="Vistas"
        value={viewsTarget}
        min={0}
        max={50_000_000}
        step={100_000}
        presets={VIEW_PRESETS}
        onChange={updateViews}
      />
      <AmountField
        label="Likes"
        value={likesTarget}
        min={0}
        max={5_000_000}
        step={10_000}
        presets={LIKE_PRESETS}
        onChange={updateLikes}
      />
      <label className="toggle panel">
        <span>Auto-escalar likes con las vistas</span>
        <button
          type="button"
          className={`switch ${autoLikes ? 'is-on' : ''}`}
          aria-pressed={autoLikes}
          onClick={() => setAutoLikes((value) => !value)}
        />
      </label>
      <AmountField
        label="Suscriptores"
        value={subsTarget}
        min={0}
        max={500_000}
        step={1_000}
        presets={SUB_PRESETS}
        onChange={(next) => setSubsTarget(clamp(next, 0, 10_000_000))}
      />
    </>
  )
}

function MonetizeMode({
  channel,
  onChannel,
  onCelebrate,
}: {
  channel: LinkedChannel | null
  onChannel: (channel: LinkedChannel | null) => void
  onCelebrate: () => void
}) {
  const [path, setPath] = useState<Path>('long')
  const [speed, setSpeed] = useState<Speed>(10)
  const [running, setRunning] = useState(false)
  const [paused, setPaused] = useState(false)
  const [subs, setSubs] = useState(0)
  const [hours, setHours] = useState(0)
  const [shorts, setShorts] = useState(0)
  const [unlocked, setUnlocked] = useState(false)
  const celebrated = useRef(false)

  const sim = useRef({
    running: false,
    speed: 10 as Speed,
    startedAt: 0,
    from: { subs: 0, hours: 0, shorts: 0 },
    path: 'long' as Path,
  })
  sim.current.speed = speed
  sim.current.path = path

  const needHours = path === 'long' || path === 'both'
  const needShorts = path === 'shorts' || path === 'both'

  useEffect(() => {
    let frame = 0
    const tick = (now: number) => {
      const state = sim.current
      if (state.running) {
        const t = easeOutCubic((now - state.startedAt) / (monetizeDuration(state.speed) * 1000))
        const nextSubs = state.from.subs + (1000 - state.from.subs) * t
        const nextHours = state.path === 'shorts' ? state.from.hours : state.from.hours + (4000 - state.from.hours) * t
        const nextShorts =
          state.path === 'long' ? state.from.shorts : state.from.shorts + (10_000_000 - state.from.shorts) * t
        setSubs(nextSubs)
        setHours(nextHours)
        setShorts(nextShorts)
        if (t >= 1) {
          state.running = false
          setRunning(false)
          setSubs(1000)
          if (state.path !== 'shorts') setHours(4000)
          if (state.path !== 'long') setShorts(10_000_000)
          setUnlocked(true)
          setPaused(false)
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  function start() {
    if (unlocked) return
    sim.current.from = { subs, hours, shorts }
    sim.current.startedAt = performance.now()
    sim.current.running = true
    setRunning(true)
    setPaused(false)
  }

  function reset() {
    sim.current.running = false
    celebrated.current = false
    setRunning(false)
    setPaused(false)
    setUnlocked(false)
    setSubs(0)
    setHours(0)
    setShorts(0)
  }

  const hoursOk = hours >= 4000
  const shortsOk = shorts >= 10_000_000
  const pathOk = path === 'both' ? hoursOk || shortsOk : path === 'long' ? hoursOk : shortsOk
  const progress = useMemo(() => {
    const parts = [Math.min(1, subs / 1000)]
    if (needHours) parts.push(Math.min(1, hours / 4000))
    if (needShorts) parts.push(Math.min(1, shorts / 10_000_000))
    return parts.reduce((sum, part) => sum + part, 0) / parts.length
  }, [subs, hours, shorts, needHours, needShorts])

  const monthly = revenueFromViews(280_000, DEFAULT_RPM)

  useEffect(() => {
    if (unlocked && !celebrated.current) {
      celebrated.current = true
      onCelebrate()
    }
  }, [unlocked, onCelebrate])

  return (
    <>
      <ModeHeading title="Monetización" lead="Sigue los requisitos YPP y el progreso del canal." />
      <ChannelPicker channel={channel} onChange={onChannel} />

      <SectionLabel title="Live Output" hint="Progreso del canal" />
      <section className="hero">
        <div className="hero-top">
          <span className="kicker">{channel ? channel.label : 'YPP Path'}</span>
          <span className={`status-pill ${unlocked ? 'is-ok' : running ? 'is-live' : ''}`}>
            <i />
            {unlocked ? 'Monetized' : running ? 'Filling' : paused ? 'Paused' : 'Tracking'}
          </span>
        </div>
        <div className="orb-wrap">
          <Orb tone="mint" state={running || unlocked ? (speed === 100 ? 'turbo' : 'live') : 'idle'} />
        </div>
        <div className="hero-metric">
          <div className="label">{unlocked ? 'Canal monetizado' : 'Progreso YPP'}</div>
          <div className="value tabular">{unlocked ? 'YPP' : `${Math.round(progress * 100)}%`}</div>
          <p className="sub tabular">
            {formatInt(subs)} / 1,000 subs
            {pathOk ? ' · ruta lista' : ''}
          </p>
        </div>
        <div className="hero-actions">
          <button type="button" className="glass-btn" onClick={reset}>
            Reset
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={running ? 'Pausar' : 'Continuar'}
            onClick={() => {
              if (running) {
                sim.current.running = false
                setRunning(false)
                setPaused(true)
              } else {
                start()
              }
            }}
          >
            {running ? <PauseIcon /> : <PlayIcon />}
          </button>
          <button
            type="button"
            className="glass-btn"
            onClick={() => {
              setSpeed(100)
              sim.current.speed = 100
              start()
            }}
          >
            Turbo
          </button>
        </div>
      </section>

      <button
        type="button"
        className="cta cta-early"
        disabled={unlocked}
        onClick={() => {
          if (running) {
            sim.current.running = false
            setRunning(false)
            setPaused(true)
          } else {
            start()
          }
        }}
      >
        {unlocked
          ? 'Monetización cumplida'
          : running
            ? 'Pausar Monetización'
            : paused
              ? 'Reanudar Monetización'
              : 'Cumplir Monetización'}
        <span aria-hidden="true">›</span>
      </button>

      <SectionLabel title="Targets" hint="Requisitos YPP" />
      <section className="panel">
        <div className="panel-head">
          <h2>Ruta</h2>
          <p>1,000 suscriptores + una vía</p>
        </div>
        <div className="segment">
          <button type="button" className={path === 'long' ? 'is-active' : ''} onClick={() => setPath('long')}>
            Largos
          </button>
          <button type="button" className={path === 'shorts' ? 'is-active' : ''} onClick={() => setPath('shorts')}>
            Shorts
          </button>
          <button type="button" className={path === 'both' ? 'is-active' : ''} onClick={() => setPath('both')}>
            Ambos
          </button>
        </div>
      </section>

      <div className="req-grid">
        <Ring value={subs} max={1000} label={`${formatInt(subs)}`} caption="Suscriptores · meta 1,000" />
        {needHours ? (
          <Ring value={hours} max={4000} label={`${formatInt(hours)} h`} caption="Horas de reproducción · 4,000" />
        ) : null}
        {needShorts ? (
          <Ring value={shorts} max={10_000_000} label={formatCompact(shorts)} caption="Vistas Shorts · 10M / 90 días" />
        ) : null}
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Velocidad</h2>
        </div>
        <div className="chips cols-3">
          {(
            [
              [1, '1x'],
              [10, '10x'],
              [100, 'Turbo'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={label}
              type="button"
              className={`chip ${speed === value ? 'is-active' : ''}`}
              onClick={() => setSpeed(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {unlocked ? (
        <section className="unlock">
          <span className="glow-badge">YPP unlocked</span>
          <h2>Monetización activa</h2>
          <p>
            {channel ? `${channel.label} · ` : ''}
            Requisitos cumplidos. Proyección mensual:{' '}
            <strong className="tabular">{formatMoney(monthly)}</strong> con 280K vistas y RPM ${DEFAULT_RPM.toFixed(2)}.
          </p>
        </section>
      ) : null}
    </>
  )
}

function PrintMode({
  video,
  onVideo,
  onRunningChange,
  onCelebrate,
}: {
  video: VideoTarget | null
  onVideo: (video: VideoTarget | null) => void
  onRunningChange: (running: boolean) => void
  onCelebrate: () => void
}) {
  const [views, setViews] = useState(5_000)
  const [rate, setRate] = useState(0.25)
  const [rateDraft, setRateDraft] = useState('0.25')
  const [rpm, setRpm] = useState(DEFAULT_RPM)
  const [rpmDraft, setRpmDraft] = useState(DEFAULT_RPM.toFixed(2))
  const [customRpm, setCustomRpm] = useState(false)
  const [status, setStatus] = useState<EngineStatus | null>(null)
  const [spark, setSpark] = useState<number[]>([0, 0])
  const celebrated = useRef(false)

  useEffect(() => {
    let alive = true
    const poll = async () => {
      try {
        const data = await fetchStatus()
        if (!alive) return
        setStatus(data)
        setSpark((prev) => (prev[prev.length - 1] === data.entregadas ? prev : [...prev.slice(-47), data.entregadas]))
      } catch {
        /* servidor no disponible todavía */
      }
    }
    poll()
    const timer = window.setInterval(poll, 2000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    setRateDraft(String(rate))
  }, [rate])

  const running = status?.running ?? false
  const done = status?.done ?? false
  const hasRun = (status?.target ?? 0) > 0
  const entregadas = status?.entregadas ?? 0
  const errores = status?.errores ?? 0
  const tasa = status?.total ? entregadas / status.total : 0
  const entregasNecesarias = rate > 0 ? Math.max(1, Math.ceil(views / rate)) : 0
  const ingresos = revenueFromViews(views, rpm)
  const videoLabel = video?.label ?? ''

  useEffect(() => {
    onRunningChange(running)
  }, [running, onRunningChange])

  useEffect(() => {
    if (done && !celebrated.current) {
      celebrated.current = true
      onCelebrate()
    }
  }, [done, onCelebrate])

  async function arm() {
    if (!video) return
    try {
      const data = await armEngine({ videoId: video.id, views, rate, rpm })
      setStatus(data)
    } catch {
      /* error al armar: el siguiente poll refrescará el estado */
    }
  }

  async function stop() {
    try {
      const data = await stopEngine()
      setStatus(data)
    } catch {
      /* noop */
    }
  }

  async function reset() {
    await stop()
    setSpark([0, 0])
  }

  function applyRpm(next: number, custom: boolean) {
    const safe = clamp(next, 0.05, 40)
    setRpm(safe)
    setCustomRpm(custom)
    setRpmDraft(safe.toFixed(2))
  }

  const statusText = running ? 'Trabajando' : done ? 'Objetivo cumplido' : hasRun ? 'Pausado' : 'Standby'

  return (
    <>
      <ModeHeading title="Money Print" lead="Arma el motor con tu video y mira las entregas en vivo." />
      <VideoPicker video={video} onChange={onVideo} />

      <SectionLabel title="Live Output" hint="Motor en vivo" />
      <section className="hero">
        <div className="hero-top">
          <span className="kicker">{video ? video.label : 'Auto-Print'}</span>
          <span className={`status-pill ${running ? 'is-live' : done ? 'is-ok' : ''}`}>
            <i />
            {statusText}
          </span>
        </div>
        <div className="orb-wrap">
          <Orb tone="iris" state={running ? 'live' : 'idle'} />
        </div>
        <div className="hero-metric">
          <div className="label">Ingresos</div>
          <div className="value tabular">{formatMoney(ingresos)}</div>
          <p className="sub tabular">
            {formatInt(views)} vistas contadas · RPM ${rpm.toFixed(2)}
          </p>
        </div>
        <div className="hero-actions">
          <button type="button" className="glass-btn" onClick={reset}>
            Reset
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={running ? 'Pausar' : 'Armar'}
            onClick={() => {
              if (running) {
                stop()
              } else {
                arm()
              }
            }}
          >
            {running ? <PauseIcon /> : <PlayIcon />}
          </button>
        </div>
      </section>

      <div className="metric-row">
        <Metric label="Entregadas" value={formatInt(entregadas)} />
        <Metric label="Errores" value={formatInt(errores)} />
        <Metric label="Tasa" value={`${Math.round(tasa * 100)}%`} />
      </div>

      {status?.warning ? (
        <section className="panel">
          <div className="panel-head">
            <h2>Proxies</h2>
            <p>Sin salida</p>
          </div>
          <p className="hint">
            bot/proxies.txt está vacío y WARP no detectado: el motor no tiene salida. Añade proxies a bot/proxies.txt o
            ejecuta warp.ps1.
          </p>
        </section>
      ) : null}

      <button type="button" className="cta cta-early" disabled={!video || done} onClick={() => (running ? stop() : arm())}>
        {done ? 'Objetivo cumplido' : running ? 'Pausar Money Print' : hasRun ? 'Reanudar Money Print' : 'Armar Money Print'}
        <span aria-hidden="true">›</span>
      </button>

      <section className="panel">
        <div className="panel-head">
          <h2>Gráfica</h2>
          <p className="tabular">
            {entregadas} / {entregasNecesarias} entregas
          </p>
        </div>
        <div className="spark-wrap">
          <Sparkline points={spark} tone="ice" />
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Actividad</h2>
          <p>{videoLabel || 'En vivo'}</p>
        </div>
        <div className="feed">
          {!status || status.recent.length === 0 ? (
            <p className="hint">Arma el motor para ver las entregas en vivo.</p>
          ) : null}
          {status?.recent.map((item) => (
            <div className="feed-card" key={`${item.ts}-${item.ip}`}>
              <div>
                <strong>{item.status === 'ok' ? 'Entrega ok' : 'Entrega err'}</strong>
                <span>{new Date(item.ts).toLocaleTimeString('es-ES')}</span>
              </div>
              <strong className="tabular">
                {item.status === 'ok' ? `${Math.round(item.watch_ms / 1000)}s` : 'fallo'}
              </strong>
            </div>
          ))}
        </div>
      </section>

      <SectionLabel title="Targets" hint="Meta, ratio y RPM" />
      <AmountField
        label="Views contadas"
        value={views}
        min={100}
        max={500_000}
        step={100}
        presets={PRINT_VIEW_PRESETS}
        onChange={setViews}
      />

      <section className="panel">
        <div className="panel-head">
          <h2>Ratio de contadas</h2>
          <p className="tabular">{Math.round(rate * 100)}%</p>
        </div>
        <div className="field-row">
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={rate}
            aria-label="Ratio de contadas"
            onChange={(event) => setRate(Number(event.target.value))}
          />
          <input
            className="num-input"
            inputMode="decimal"
            value={rateDraft}
            aria-label="Ratio de contadas personalizado"
            onChange={(event) => setRateDraft(event.target.value)}
            onBlur={() => {
              const parsed = Number(rateDraft.replace(',', '.'))
              if (Number.isFinite(parsed) && parsed > 0 && parsed <= 1) setRate(parsed)
              else setRateDraft(String(rate))
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
            }}
          />
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>RPM</h2>
          <p>Ingreso por 1,000 vistas</p>
        </div>
        <div className="chips cols-2">
          {RPM_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`chip ${!customRpm && rpm === preset.rpm ? 'is-active' : ''}`}
              onClick={() => applyRpm(preset.rpm, false)}
            >
              {preset.label} ${preset.rpm.toFixed(2)}
            </button>
          ))}
          <button type="button" className={`chip ${customRpm ? 'is-active' : ''}`} onClick={() => setCustomRpm(true)}>
            Custom
          </button>
        </div>
        {customRpm ? (
          <div className="field-row">
            <input
              type="range"
              min={0.05}
              max={20}
              step={0.05}
              value={Math.min(rpm, 20)}
              aria-label="RPM personalizado"
              onChange={(event) => applyRpm(Number(event.target.value), true)}
            />
            <input
              className="num-input"
              inputMode="decimal"
              value={rpmDraft}
              aria-label="RPM"
              onChange={(event) => setRpmDraft(event.target.value)}
              onBlur={() => {
                const parsed = Number(rpmDraft.replace(',', '.'))
                if (Number.isFinite(parsed)) applyRpm(parsed, true)
                else setRpmDraft(rpm.toFixed(2))
              }}
            />
          </div>
        ) : null}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Ritmo necesario</h2>
          <p>Cálculo automático</p>
        </div>
        <div className="calc-grid">
          <Calc label="Entregas necesarias" value={formatInt(entregasNecesarias)} />
          <Calc label="Entregadas" value={formatInt(entregadas)} />
          <Calc label="Errores" value={formatInt(errores)} />
          <Calc label="Tasa" value={`${Math.round(tasa * 100)}%`} />
          <Calc label="Views contadas" value={formatCompact(views)} />
          <Calc label="Ingresos" value={formatMoney(ingresos)} />
        </div>
      </section>
    </>
  )
}

function ModeHeading({ title, lead }: { title: string; lead: string }) {
  return (
    <header className="mode-heading">
      <h1 className="mode-title">{title}</h1>
      <p className="mode-lead">{lead}</p>
    </header>
  )
}

function SectionLabel({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="section-kicker section-gap">
      <span>{title}</span>
      <em>{hint}</em>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric-card">
      <span>{label}</span>
      <strong className="tabular">{value}</strong>
    </div>
  )
}

function Calc({ label, value }: { label: string; value: string }) {
  return (
    <div className="calc-card">
      <span>{label}</span>
      <strong className="tabular">{value}</strong>
    </div>
  )
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 6.5v11l9-5.5-9-5.5Z" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 6h3v12H8zM13 6h3v12h-3z" />
    </svg>
  )
}
