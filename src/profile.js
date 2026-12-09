const USER_RE = /^[A-Za-z0-9._]{1,30}$/
const PROFILE_URL_RE = /instagram\.com\/([A-Za-z0-9._]{1,30})\/?/i
const MEDIA_URL_RE = /instagram\.com\/(?:[^/]+\/)?(?:reels?|p|tv)\//i
const RESERVED = new Set([
  'accounts',
  'ajax',
  'api',
  'direct',
  'emails',
  'explore',
  'graphql',
  'legal',
  'p',
  'privacy',
  'reel',
  'reels',
  'stories',
  'tv',
])

function asUsername(value) {
  const username = String(value || '').replace(/^@/, '')
  if (!USER_RE.test(username) || RESERVED.has(username.toLowerCase())) return null
  return username
}

/** Profile username from @handle or instagram.com/{user}. Null for reel/post.
 * @example parseProfile('https://www.instagram.com/purplestockapp/')
 */
export function parseProfile(input) {
  const raw = String(input ?? '').trim()
  if (!raw) return null
  if (MEDIA_URL_RE.test(raw)) return null
  if (raw.startsWith('@')) return asUsername(raw)
  const fromUrl = raw.match(PROFILE_URL_RE)
  if (fromUrl) return asUsername(fromUrl[1])
  return null
}

export function invalidProfile(value) {
  return new Error(`perfil inválido: ${value} (esperado @usuario ou URL instagram.com/{usuario})`)
}
