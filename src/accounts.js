import { igRest, loadIgPage } from './client.js'
import { compactAccounts } from './compact.js'
import { IG_ORIGIN, SSO_USERS_PATH } from './constants.js'
import { wrapNetwork } from './ig-http.js'

function ssoUsersBody(session) {
  const params = new URLSearchParams()
  params.set('fb_dtsg', session.dtsg || '')
  params.set('jazoest', session.jazoest || '')
  return params.toString()
}

function throwIfFail(payload) {
  const status = payload?.status
  if (status && status !== 'ok') {
    throw new Error(`não foi possível listar as contas: ${payload.message || status}`)
  }
}

/** Linked Instagram handles from FXCAL SSO (Switch accounts).
 * @example await fetchAccounts({ fetchImpl, configPath, env: {} })
 */
export async function fetchAccounts(opts = {}) {
  const url = `${IG_ORIGIN}/`
  try {
    const session = await loadIgPage(url, opts)
    const payload = await igRest({
      method: 'POST',
      path: SSO_USERS_PATH,
      body: ssoUsersBody(session),
      session,
      opts,
    })
    throwIfFail(payload)
    return compactAccounts(payload, { current: session.channel })
  } catch (error) {
    wrapNetwork(error, url)
  }
}
