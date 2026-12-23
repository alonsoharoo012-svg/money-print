type OrbTone = 'iris' | 'peach' | 'mint' | 'violet'
type OrbState = 'idle' | 'live' | 'turbo'

const TONES: Record<OrbTone, string> = {
  iris: 'orb-iris',
  peach: 'orb-peach',
  mint: 'orb-mint',
  violet: 'orb-violet',
}

export function Orb({
  tone = 'iris',
  size = 62,
  state = 'idle',
}: {
  tone?: OrbTone
  size?: number
  state?: OrbState
}) {
  return (
    <div className={`orb-stage is-${state}`} style={{ width: size, height: size }}>
      <span className="orb-aura" />
      <div className={`orb ${TONES[tone]}`} style={{ width: size, height: size }} aria-hidden="true">
        <span className="orb-eye orb-eye-left" />
        <span className="orb-eye orb-eye-right" />
      </div>
    </div>
  )
}
