import { randomUUID } from 'node:crypto'

import { igRestRaw, loadIgPage } from './client.js'
import { csrfFromCookie, mergeSetCookie, saveIgConfig } from './config.js'
import { IG_ORIGIN, SSO_LOGIN_PATH } from './constants.js'
import { headerSetCookies, wrapNetwork } from './ig-http.js'

function asHandle(value) {
  return String(value || '')
    .trim()
    .replace(/^@/, '')
}

function ssoLoginBody(session, username, waterfallId) {
  const params = new URLSearchParams()
  params.set('igUsername', username)
  params.set('waterfall_id', waterfallId)
  params.set('jazoest', session.jazoest || '')
  params.set('fb_dtsg', session.dtsg || '')
  return params.toString()
}

function switchFailReason(payload) {
  return payload?.failure_message || payload?.message || payload?.status || 'authenticated false'
}

function throwIfRejected(payload) {
  if (payload?.authenticated === true && (!payload.status || payload.status === 'ok')) return
  throw new Error(`não foi possível trocar de conta: ${switchFailReason(payload)}`)
}

function hasSessionidSetCookie(lines) {
  return lines.some((line) => /^sessionid=/i.test(String(line).split(';')[0].trim()))
}

async function persistSwitchCookie(auth, response, opts) {
  const lines = headerSetCookies(response.headers)
  if (!hasSessionidSetCookie(lines)) throw new Error('troca sem sessionid no Set-Cookie')
  const cookie = mergeSetCookie(auth.cookie, lines)
  await saveIgConfig({
    configPath: opts.configPath,
    env: opts.env,
    cookie,
    csrf: csrfFromCookie(cookie),
  })
}

function compactSwitch(username, env) {
  const result = { username, switched: true }
  if (String(env?.IG_COOKIE || '').trim()) result.envCookieWins = true
  return result
}

async function postSsoLogin(url, username, opts) {
  const session = await loadIgPage(url, opts)
  const { auth, response, json } = await igRestRaw({
    method: 'POST',
    path: SSO_LOGIN_PATH,
    body: ssoLoginBody(session, username, opts.waterfallId || randomUUID()),
    session,
    opts,
  })
  throwIfRejected(json)
  await persistSwitchCookie(auth, response, opts)
  return compactSwitch(username, opts.env)
}

/** Switch the web session among linked handles and persist Set-Cookie.
 * @example await switchAccount({ username: 'hora_solar', fetchImpl, configPath, env: {} })
 */
export async function switchAccount(args = {}) {
  const username = asHandle(args.username)
  if (!username) throw new Error('username é obrigatório')
  const url = `${IG_ORIGIN}/`
  try {
    return await postSsoLogin(url, username, args)
  } catch (error) {
    wrapNetwork(error, url)
  }
}
