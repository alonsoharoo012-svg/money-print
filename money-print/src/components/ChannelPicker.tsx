import { useEffect, useState } from 'react'
import { parseChannelInput, type LinkedChannel } from '../lib/channel'

export function ChannelPicker({
  channel,
  onChange,
}: {
  channel: LinkedChannel | null
  onChange: (channel: LinkedChannel | null) => void
}) {
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [synced, setSynced] = useState(false)

  useEffect(() => {
    if (!channel) {
      setSynced(false)
      return
    }
    setSynced(false)
    const timer = window.setTimeout(() => setSynced(true), 700)
    return () => window.clearTimeout(timer)
  }, [channel])

  function link(parsed: LinkedChannel) {
    setError('')
    setDraft('')
    setEditing(false)
    onChange(parsed)
  }

  function commit(raw: string) {
    const parsed = parseChannelInput(raw)
    if (!parsed) {
      setError('Pega un enlace de canal o un @handle.')
      return
    }
    link(parsed)
  }

  const showForm = !channel || editing

  return (
    <section className="channel-card">
      <div className="section-kicker">
        <span>Canal</span>
        <em>Canal objetivo</em>
      </div>

      {channel && !editing ? (
        <div className="channel-linked">
          <div
            className="channel-avatar"
            style={{
              background: `linear-gradient(145deg, hsl(${channel.hue} 80% 72%), hsl(${(channel.hue + 48) % 360} 70% 52%))`,
            }}
            aria-hidden="true"
          >
            {channel.initials}
          </div>
          <div className="channel-copy">
            <strong>{channel.label}</strong>
            <span className={`status-pill ${synced ? 'is-ok' : 'is-live'}`}>
              <i />
              {synced ? 'Synchronized' : 'Canal vinculado'}
            </span>
          </div>
          <div className="channel-mini-actions">
            <button
              type="button"
              className="text-btn"
              onClick={() => {
                setEditing(true)
                setDraft('')
                setError('')
              }}
            >
              Cambiar
            </button>
            <button
              type="button"
              className="text-btn"
              onClick={() => {
                onChange(null)
                setEditing(false)
                setDraft('')
                setError('')
              }}
            >
              Quitar
            </button>
          </div>
        </div>
      ) : null}

      {showForm ? (
        <form
          className="channel-form"
          onSubmit={(event) => {
            event.preventDefault()
            commit(draft)
          }}
        >
          <input
            className="channel-input"
            value={draft}
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="@handle o enlace"
            aria-label="Enlace del canal objetivo"
            onPaste={(event) => {
              const text = event.clipboardData.getData('text')
              const parsed = parseChannelInput(text)
              if (!parsed) return
              event.preventDefault()
              link(parsed)
            }}
            onChange={(event) => {
              const next = event.target.value
              setDraft(next)
              setError('')
              if (/youtube\.com|youtu\.be|^https?:\/\//i.test(next.trim())) {
                const parsed = parseChannelInput(next)
                if (parsed) link(parsed)
              }
            }}
          />
          <button type="submit" className="glass-btn channel-submit">
            Vincular
          </button>
        </form>
      ) : null}

      {editing ? (
        <button
          type="button"
          className="text-btn channel-cancel"
          onClick={() => {
            setEditing(false)
            setDraft('')
            setError('')
          }}
        >
          Cancelar
        </button>
      ) : null}

      {error ? <p className="channel-error">{error}</p> : null}
    </section>
  )
}
