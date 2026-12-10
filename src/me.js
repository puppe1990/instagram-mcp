import { igRest, loadIgPage } from './client.js'
import { compactMe } from './compact.js'
import { IG_ORIGIN, WEB_FORM_PATH } from './constants.js'
import { wrapNetwork } from './ig-http.js'

function throwIfFail(payload) {
  const status = payload?.status
  if (status && status !== 'ok') {
    throw new Error(`não foi possível ler a conta: ${payload.message || status}`)
  }
}

/** Signed-in account from web_form_data (no email/phone).
 * @example await fetchMe({ fetchImpl, configPath, env: {} })
 */
export async function fetchMe(opts = {}) {
  const url = `${IG_ORIGIN}/`
  try {
    const session = await loadIgPage(url, opts)
    const payload = await igRest({ method: 'GET', path: WEB_FORM_PATH, session, opts })
    throwIfFail(payload)
    return compactMe(payload, { username: session.channel })
  } catch (error) {
    wrapNetwork(error, url)
  }
}
