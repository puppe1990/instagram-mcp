import { igRest, loadIgPage, wrapNetwork } from './client.js'
import { compactMe } from './compact.js'
import { ACCOUNT_EDIT_PATH, IG_ORIGIN, WEB_FORM_PATH } from './constants.js'

const PATCH_KEYS = ['biography', 'firstName', 'username', 'externalUrl', 'chainingEnabled']

function hasPatch(patch) {
  return PATCH_KEYS.some((key) => patch[key] !== undefined && patch[key] !== null)
}

function asFlag(value) {
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (value === 'true' || value === 'false') return value
  return value ? 'true' : 'false'
}

function editBody(form, patch) {
  const username = String(patch.username ?? form.username ?? '').trim()
  if (!username) throw new Error('username é obrigatório')
  const params = new URLSearchParams()
  params.set('biography', String(patch.biography ?? form.biography ?? ''))
  params.set('chaining_enabled', asFlag(patch.chainingEnabled ?? form.chaining_enabled ?? true))
  params.set('external_url', String(patch.externalUrl ?? form.external_url ?? ''))
  params.set('first_name', String(patch.firstName ?? form.first_name ?? ''))
  params.set('username', username)
  return params
}

function throwIfFail(payload) {
  if (payload?.status && payload.status !== 'ok') {
    throw new Error(`não foi possível editar: ${payload.message || payload.status}`)
  }
}

/** Merge a bio/name/username/site patch onto the current web form.
 * @example await editProfile({ biography: 'oi', fetchImpl, configPath, env: {} })
 */
export async function editProfile({
  biography,
  firstName,
  username,
  externalUrl,
  chainingEnabled,
  fetchImpl,
  configPath,
  env,
} = {}) {
  const patch = { biography, firstName, username, externalUrl, chainingEnabled }
  if (!hasPatch(patch)) {
    throw new Error('informe biography, firstName, username ou externalUrl')
  }
  const opts = { fetchImpl, configPath, env }
  const url = `${IG_ORIGIN}/`
  try {
    const session = await loadIgPage(url, opts)
    const current = await igRest({ method: 'GET', path: WEB_FORM_PATH, session, opts })
    const form = { ...(current?.form_data || {}) }
    if (!form.username && session.channel) form.username = session.channel
    const payload = await igRest({
      method: 'POST',
      path: ACCOUNT_EDIT_PATH,
      body: editBody(form, patch).toString(),
      session,
      opts,
    })
    throwIfFail(payload)
    const merged = {
      username: patch.username ?? form.username,
      first_name: patch.firstName ?? form.first_name,
      biography: patch.biography ?? form.biography,
      external_url: patch.externalUrl ?? form.external_url,
      chaining_enabled: patch.chainingEnabled ?? form.chaining_enabled,
    }
    return compactMe({ form_data: merged }, { username: session.channel })
  } catch (error) {
    wrapNetwork(error, url)
  }
}
