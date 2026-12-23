import { useEffect, useState } from 'react'
import { clamp, formatCompact, parseAmount } from '../lib/format'

export function AmountField({
  label,
  value,
  min,
  max,
  step,
  presets,
  formatPreset,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  presets: number[]
  formatPreset?: (value: number) => string
  onChange: (value: number) => void
}) {
  const [draft, setDraft] = useState(formatCompact(value))
  const sliderMax = Math.max(max, value)

  useEffect(() => {
    setDraft(formatCompact(value))
  }, [value])

  function commit(raw: string) {
    const parsed = parseAmount(raw)
    if (parsed == null) {
      setDraft(formatCompact(value))
      return
    }
    onChange(clamp(parsed, min, Math.max(max, parsed)))
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{label}</h2>
        <p className="tabular">{formatCompact(value)}</p>
      </div>
      <div className={`chips ${presets.length >= 4 ? 'cols-4' : 'cols-3'}`}>
        {presets.map((preset) => (
          <button
            key={preset}
            type="button"
            className={`chip ${value === preset ? 'is-active' : ''}`}
            onClick={() => onChange(preset)}
          >
            {formatPreset ? formatPreset(preset) : formatCompact(preset)}
          </button>
        ))}
      </div>
      <div className="field-row">
        <input
          type="range"
          min={min}
          max={sliderMax}
          step={step}
          value={Math.min(value, sliderMax)}
          aria-label={label}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <input
          className="num-input"
          inputMode="decimal"
          value={draft}
          aria-label={`${label} personalizado`}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => commit(draft)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit(draft)
          }}
        />
      </div>
    </section>
  )
}
