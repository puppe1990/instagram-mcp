import { SESSION_EXPIRED_MESSAGE } from './constants.js'

function firstMatch(html, patterns) {
  for (const pattern of patterns) {
    const match = html.match(pattern)
    if (match) return match[1]
  }
  return null
}

function decodeEntities(text) {
  return String(text)
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
}

export function jazoestFromDtsg(token) {
  let sum = 0
  for (const ch of String(token)) sum += ch.charCodeAt(0)
  return `2${sum}`
}

function channelFromTitle(title) {
  const match =
    title.match(/^(.+?) on Instagram/i) ||
    title.match(/^(.+?) no Instagram/i) ||
    title.match(/^Reel by ([^\s•]+)/i)
  return match ? match[1].trim() : ''
}

function ogContent(html, property) {
  const pattern = new RegExp(`property="og:${property}" content="([^"]*)"`, 'i')
  const match = String(html || '').match(pattern)
  return match ? decodeEntities(match[1]) : ''
}

function pageAuthTokens(html) {
  const csrf = firstMatch(html, [/"csrf_token":"([^"]+)"/])
  const lsd = firstMatch(html, [/"LSD",\[\],\{"token":"([^"]+)"/, /"lsd":"([^"]+)"/])
  const dtsg = firstMatch(html, [
    /"DTSGInitialData",\[\],\{"token":"([^"]+)"/,
    /"dtsg":\{"token":"([^"]+)"/,
  ])
  return { csrf, lsd, dtsg, jazoest: dtsg ? jazoestFromDtsg(dtsg) : null }
}

/** Tokens + og meta from a logged-in Instagram HTML page.
 * @example parsePageTokens(html)
 */
export function parsePageTokens(html) {
  const auth = pageAuthTokens(html)
  const title = ogContent(html, 'title')
  const username = firstMatch(html, [
    /"owner":\{[^{}]*"username":"([^"]+)"/,
    /"username":"([^"]+)"/,
  ])
  return {
    ...auth,
    title,
    channel: username || channelFromTitle(title),
    description: ogContent(html, 'description'),
    image: ogContent(html, 'image'),
    ogUrl: ogContent(html, 'url'),
    rolloutHash: firstMatch(html, [/"rollout_hash":"([^"]+)"/]),
    wwwClaim: firstMatch(html, [/"claim":"(hmac\.[^"]+)"/]),
  }
}

export function assertLoggedInPage(html, finalUrl) {
  const href = String(finalUrl || '')
  if (/\/accounts\/login/i.test(href)) throw new Error(SESSION_EXPIRED_MESSAGE)
  if (/"require_login"\s*:\s*true/i.test(html)) throw new Error(SESSION_EXPIRED_MESSAGE)
}

export function captionFromOgTitle(title) {
  const raw = String(title || '')
  const match = raw.match(/on Instagram:\s*[""]([\s\S]+)[""]\s*$/i)
  if (match) return match[1]
  const pt = raw.match(/no Instagram:\s*[""]([\s\S]+)[""]\s*$/i)
  return pt ? pt[1] : ''
}
