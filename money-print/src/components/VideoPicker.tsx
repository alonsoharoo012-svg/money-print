import { useEffect, useState } from 'react'

export type VideoTarget = {
  id: string
  label: string
  initials: string
  hue: number
}

const ID_RE = /^[\w-]{11}$/

export function parseVideoInput(raw: string): VideoTarget | null {
  const text = raw.trim()
  if (!text) return null

  let id = ''
  if (ID_RE.test(text)) {
    id = text
  } else {
    const candidate = /^https?:\/\//i.test(text) ? text : looksLikeYoutube(text) ? `https://${text}` : ''
    if (!candidate) return null
    let url: URL
    try {
      url = new URL(candidate)
    } catch {
      return null
    }
    const host = url.hostname.replace(/^www\./i, '').replace(/^m\./i, '').toLowerCase()
    if (host !== 'youtube.com' && host !== 'youtu.be') return null
    if (host === 'youtu.be') {
      id = url.pathname.split('/').filter(Boolean)[0] ?? ''
    } else {
      const parts = url.pathname.split('/').filter(Boolean)
      const watchId = url.searchParams.get('v')
      if (url.pathname.startsWith('/watch') && watchId) id = watchId
      else if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) id = parts[1]
    }
  }

  if (!ID_RE.test(id)) return null
  return {
    id,
    label: id,
    initials: 'YT',
    hue: hueFor(id),
  }
}

function looksLikeYoutube(text: string): boolean {
  return /^(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\//i.test(text)
}

function hueFor(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) % 360
  return hash
}

export function VideoPicker({
  video,
  onChange,
}: {
  video: VideoTarget | null
  onChange: (video: VideoTarget | null) => void
}) {
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [synced, setSynced] = useState(false)

  useEffect(() => {
    if (!video) {
      setSynced(false)
      return
    }
    setSynced(false)
    const timer = window.setTimeout(() => setSynced(true), 700)
    return () => window.clearTimeout(timer)
  }, [video])

  function link(parsed: VideoTarget) {
    setError('')
    setDraft('')
    setEditing(false)
    onChange(parsed)
  }

  function commit(raw: string) {
    const parsed = parseVideoInput(raw)
    if (!parsed) {
      setError('Pega un enlace de video o su ID de 11 caracteres.')
      return
    }
    link(parsed)
  }

  const showForm = !video || editing

  return (
    <section className="channel-card">
      <div className="section-kicker">
        <span>Video</span>
        <em>Video objetivo</em>
      </div>

      {video && !editing ? (
        <div className="channel-linked">
          <div
            className="channel-avatar"
            style={{
              background: `linear-gradient(145deg, hsl(${video.hue} 80% 72%), hsl(${(video.hue + 48) % 360} 70% 52%))`,
            }}
            aria-hidden="true"
          >
            {video.initials}
          </div>
          <div className="channel-copy">
            <strong>{video.label}</strong>
            <span className={`status-pill ${synced ? 'is-ok' : 'is-live'}`}>
              <i />
              {synced ? 'Synchronized' : 'Video vinculado'}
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
            placeholder="Enlace del video o ID"
            aria-label="Video objetivo"
            onPaste={(event) => {
              const text = event.clipboardData.getData('text')
              const parsed = parseVideoInput(text)
              if (!parsed) return
              event.preventDefault()
              link(parsed)
            }}
            onChange={(event) => {
              const next = event.target.value
              setDraft(next)
              setError('')
              if (/youtube\.com|youtu\.be|^https?:\/\//i.test(next.trim())) {
                const parsed = parseVideoInput(next)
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
