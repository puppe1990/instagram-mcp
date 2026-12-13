import { igRest, loadIgPage } from './client.js'
import { compactConvert } from './compact.js'
import { CONVERT_ACCOUNT_PATH, IG_ORIGIN } from './constants.js'
import { wrapNetwork } from './ig-http.js'

const ACCOUNT_TYPES = { business: '2', creator: '3' }

function asCategoryId(value) {
  return String(value ?? '').trim()
}

function asAccountType(value) {
  const raw = String(value || 'business')
    .trim()
    .toLowerCase()
  if (!ACCOUNT_TYPES[raw]) {
    throw new Error(`tipo de conta inválido: ${value} (esperado business ou creator)`)
  }
  return raw
}

function convertBody({ accountType, categoryId, showCategory }) {
  const params = new URLSearchParams()
  params.set('entry_point', 'ig_web_settings')
  params.set('to_account_type', ACCOUNT_TYPES[accountType])
  params.set('category_id', categoryId)
  params.set('should_show_category', showCategory ? '1' : '0')
  params.set('set_public', 'true')
  params.set('should_bypass_contact_check', 'true')
  params.set('create_business_id', 'false')
  return params.toString()
}

function convertFailReason(payload) {
  return payload?.message || payload?.status || 'status fail'
}

function throwIfFail(payload) {
  if (payload?.status && payload.status !== 'ok') {
    throw new Error(`não foi possível converter: ${convertFailReason(payload)}`)
  }
}

async function postConvert(url, fields, opts) {
  const session = await loadIgPage(url, opts)
  const payload = await igRest({
    method: 'POST',
    path: CONVERT_ACCOUNT_PATH,
    body: convertBody(fields),
    session,
    opts,
  })
  throwIfFail(payload)
  return compactConvert({
    username: session.channel,
    accountType: fields.accountType,
    categoryId: fields.categoryId,
    showCategory: fields.showCategory,
  })
}

/** Convert the signed-in web account to Business or Creator.
 * Polariz hopper 2026-12-13: POST /api/v1/business/account/convert_account/
 * with entry_point ig_web_settings. Contact and Facebook Page stay hopper.
 * @example await convertAccount({ categoryId: '2211', fetchImpl, configPath, env: {} })
 */
export async function convertAccount(args = {}) {
  const categoryId = asCategoryId(args.categoryId)
  if (!categoryId) throw new Error('categoryId é obrigatório')
  const accountType = asAccountType(args.accountType)
  const showCategory = args.showCategory !== false
  const url = `${IG_ORIGIN}/`
  try {
    return await postConvert(
      url,
      { accountType, categoryId, showCategory },
      {
        fetchImpl: args.fetchImpl,
        configPath: args.configPath,
        env: args.env,
      },
    )
  } catch (error) {
    wrapNetwork(error, url)
  }
}
