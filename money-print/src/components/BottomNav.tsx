export type Mode = 'libre' | 'monetiza' | 'print'

const ITEMS: { id: Mode; label: string; hint: string }[] = [
  { id: 'libre', label: 'Libre', hint: 'Modo Libre' },
  { id: 'monetiza', label: 'YPP', hint: 'Monetización' },
  { id: 'print', label: 'Print', hint: 'Money Print' },
]

export function BottomNav({
  mode,
  onChange,
  printing,
}: {
  mode: Mode
  onChange: (mode: Mode) => void
  printing: boolean
}) {
  const index = Math.max(
    0,
    ITEMS.findIndex((item) => item.id === mode),
  )

  return (
    <nav className="bottom-nav" aria-label="Modos del simulador">
      <span className="nav-indicator" style={{ transform: `translateX(${index * 100}%)` }} />
      {ITEMS.map((item) => {
        const active = item.id === mode
        return (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${active ? 'is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            aria-label={item.hint}
            onClick={() => onChange(item.id)}
          >
            <NavIcon id={item.id} />
            <span>{item.label}</span>
            {item.id === 'print' && printing ? <i className="nav-dot" /> : null}
          </button>
        )
      })}
    </nav>
  )
}

function NavIcon({ id }: { id: Mode }) {
  if (id === 'libre') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 7h16M4 12h10M4 17h13" />
        <circle cx="17" cy="12" r="2" />
      </svg>
    )
  }
  if (id === 'monetiza') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3.5 14.2 8l5 .7-3.6 3.5.9 5L12 15.8 7.5 17.2l.9-5L4.8 8.7l5-.7L12 3.5Z" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 16.5 12 4l7 12.5H5Z" />
      <path d="M9 16.5h6v3H9z" />
    </svg>
  )
}
