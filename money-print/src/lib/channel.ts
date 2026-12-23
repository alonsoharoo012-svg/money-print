export type ChannelKind = 'handle' | 'custom' | 'id'

export type LinkedChannel = {
  handle: string
  label: string
  displayName: string
  kind: ChannelKind
  initials: string
  hue: number
}

const HANDLE_RE = /^[A-Za-z0-9._-]{3,30}$/

export function parseChannelInput(raw: string): LinkedChannel | null {
  const text = raw.trim()
  if (!text) return null

  if (text.startsWith('@') && !text.includes('/') && !text.includes(' ')) {
    return fromHandle(text.slice(1), 'handle')
  }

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

  const parts = url.pathname.split('/').filter(Boolean).map((part) => decodeURIComponent(part))
  if (parts.length === 0) return null

  if (parts[0].startsWith('@')) return fromHandle(parts[0].slice(1), 'handle')
  if ((parts[0] === 'c' || parts[0] === 'user') && parts[1]) return fromHandle(parts[1], 'custom')
  if (parts[0] === 'channel' && parts[1]) return fromChannelId(parts[1])
  return null
}

function looksLikeYoutube(text: string): boolean {
  return /^(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\//i.test(text)
}

function fromHandle(value: string, kind: ChannelKind): LinkedChannel | null {
  const handle = value.replace(/^@/, '').trim()
  if (!HANDLE_RE.test(handle)) return null
  return {
    handle,
    label: `@${handle}`,
    displayName: titleCase(handle),
    kind,
    initials: initialsFor(handle),
    hue: hueFor(handle),
  }
}

function fromChannelId(value: string): LinkedChannel | null {
  const id = value.trim()
  if (!/^UC[\w-]{10,}$/i.test(id) && !/^[\w-]{8,}$/.test(id)) return null
  const short = id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id
  return {
    handle: id,
    label: short,
    displayName: 'Canal',
    kind: 'id',
    initials: id.slice(0, 2).toUpperCase(),
    hue: hueFor(id),
  }
}

function titleCase(value: string): string {
  return value
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function initialsFor(value: string): string {
  const clean = value.replace(/[^A-Za-z0-9]/g, '')
  return (clean.slice(0, 2) || 'YT').toUpperCase()
}

function hueFor(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) % 360
  return hash
}
