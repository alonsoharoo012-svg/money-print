const BITS = Array.from({ length: 18 }, (_, index) => index)

export function Celebration({ burst }: { burst: number }) {
  if (burst <= 0) return null
  return (
    <div className="celebration" key={burst} aria-hidden="true">
      <div className="celebration-glow" />
      {BITS.map((bit) => (
        <i
          key={bit}
          style={{
            ['--i' as string]: bit,
            ['--x' as string]: `${8 + ((bit * 47) % 80)}%`,
            ['--d' as string]: `${0.7 + (bit % 5) * 0.12}s`,
          }}
        />
      ))}
    </div>
  )
}
