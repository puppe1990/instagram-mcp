import { igGraphql, loadIgPage } from './client.js'
import { compactInsights } from './compact.js'
import { dsUserIdFromCookie, requireIgAuth } from './config.js'
import { IG_ORIGIN } from './constants.js'
import { wrapNetwork } from './ig-http.js'

export const INSIGHTS_TIMEFRAMES = [7, 14, 30, 90]
export const INSIGHTS_TIMEZONE = 'America/Los_Angeles'
const PROFESSIONAL_ONLY_MESSAGE = 'insights só na conta profissional (Business ou Creator)'

export function asTimeframe(value) {
  const days = value == null || value === '' ? 30 : Number(value)
  if (!INSIGHTS_TIMEFRAMES.includes(days)) {
    throw new Error(`timeframe inválido: ${value} (esperado 7, 14, 30 ou 90)`)
  }
  return days
}

function zonedDateKey(ms, timeZone) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms))
}

function startOfZonedDayUnix(nowMs, timeZone) {
  const key = zonedDateKey(nowMs, timeZone)
  let lo = nowMs - 48 * 3600 * 1000
  let hi = nowMs + 1
  while (hi - lo > 1000) {
    const mid = Math.floor((lo + hi) / 2)
    if (zonedDateKey(mid, timeZone) === key) hi = mid
    else lo = mid + 1
  }
  let start = hi
  while (zonedDateKey(start - 1000, timeZone) === key) start -= 1000
  return Math.floor(start / 1000)
}

/** Polariz DateTime.now(Timezone.PST8PDT) window: start of the day N days ago
 * through 23:59:59 of the current PST day. O backend agrupa por dia (UTC) e
 * descarta o dia do currentPeriodEnd; fechando em "agora" as views do dia
 * corrente somem (NL 2026-12-14: agora = 0 views, 23:59:59 PST = 4 views).
 * @example insightsPeriod(30, 1797181457433)
 */
export function insightsPeriod(days, nowMs = Date.now()) {
  const rollingEnd = Math.floor(nowMs / 1000)
  return {
    currentPeriodStart: startOfZonedDayUnix(nowMs - days * 86400000, INSIGHTS_TIMEZONE),
    currentPeriodEnd: startOfZonedDayUnix(nowMs + 86400000, INSIGHTS_TIMEZONE) - 1,
    rollingStart: rollingEnd - days * 86400,
    rollingEnd,
  }
}

function queryParams(userId) {
  return { access_token: '', id: userId }
}

function accountVariables(userId, period) {
  return {
    query_params: queryParams(userId),
    currentPeriodStart: period.currentPeriodStart,
    currentPeriodEnd: period.currentPeriodEnd,
  }
}

function topVariables(userId, period) {
  return {
    query_params: queryParams(userId),
    currentPeriodStart: period.rollingStart,
    currentPeriodEnd: period.rollingEnd,
    num_of_top_media: 5,
    query_saber_real_time: false,
  }
}

function metricValue(set) {
  const value = set?.results?.[0]?.value
  return typeof value === 'number' ? value : 0
}

function accountNode(payload) {
  const manager = payload?.data?.user?.business_manager
  if (!manager) throw new Error(PROFESSIONAL_ONLY_MESSAGE)
  return manager.account_insights_node || {}
}

function asProductType(value) {
  const raw = String(value || '').toUpperCase()
  if (raw === 'CLIPS' || raw === 'REELS') return 'clips'
  if (raw === 'STORIES' || raw === 'STORY') return 'stories'
  if (raw === 'CAROUSEL' || raw === 'CAROUSEL_CONTAINER') return 'carousel'
  return 'feed'
}

/** views_by_media_and_follow_types traz códigos numéricos de tipo de mídia
 * (NL 2026-12-14: 16 = reel, 9 = carrossel, 2 = post simples) e o tipo de
 * follow como segunda dimensão. Código desconhecido cai em `other`.
 */
const VIEWS_BY_MEDIA_CODE = { 2: 'feed', 9: 'carousel', 16: 'clips' }

function viewsBucket(value) {
  const raw = String(value ?? '')
    .trim()
    .toUpperCase()
  if (/^\d+$/.test(raw)) return VIEWS_BY_MEDIA_CODE[Number(raw)] || 'other'
  if (raw === 'CLIPS' || raw === 'REELS') return 'clips'
  if (raw === 'STORIES' || raw === 'STORY') return 'stories'
  if (raw === 'CAROUSEL') return 'carousel'
  if (raw === 'FEED') return 'feed'
  return 'other'
}

function viewsByTypeFromResults(results) {
  const viewsByType = { clips: 0, feed: 0, carousel: 0, stories: 0, other: 0 }
  for (const row of results || []) {
    const bucket = viewsBucket(row?.dimension_values?.[0])
    viewsByType[bucket] += Number(row.value) || 0
  }
  return viewsByType
}

function nestedTotal(node, field) {
  return node?.[field]?.value?.results?.[0]?.total_value ?? 0
}

function compactTopNode(node) {
  return {
    mediaId: String(node?.instagram_media_id || ''),
    productType: asProductType(node?.instagram_media_product_type),
    views: nestedTotal(node, 'umapi_views_count'),
    accountsEngaged: nestedTotal(node, 'interacted_accounts'),
    takenAt: node?.creation_time ?? null,
  }
}

function mergeTopContent(viewNodes, interactNodes) {
  const map = new Map()
  for (const node of viewNodes || []) {
    const row = compactTopNode(node)
    if (row.mediaId) map.set(row.mediaId, row)
  }
  for (const node of interactNodes || []) {
    const row = compactTopNode(node)
    if (!row.mediaId) continue
    const prev = map.get(row.mediaId)
    if (!prev) {
      map.set(row.mediaId, row)
      continue
    }
    prev.accountsEngaged = row.accountsEngaged
    if (!prev.views) prev.views = row.views
  }
  return [...map.values()]
}

async function queryDashboard(session, userId, period, opts) {
  const account = accountVariables(userId, period)
  const top = topVariables(userId, period)
  const [views, interactions, profile, followers, viewsByContent, topViews, topInteractions] =
    await Promise.all([
      igGraphql('insightsViews', account, session, opts),
      igGraphql('insightsInteractions', { ...account, hideAccountsEngaged: false }, session, opts),
      igGraphql('insightsProfile', account, session, opts),
      igGraphql('insightsFollowers', { userID: userId }, session, opts),
      igGraphql('insightsViewsByContent', account, session, opts),
      igGraphql('insightsTopViews', top, session, opts),
      igGraphql('insightsTopInteractions', top, session, opts),
    ])
  return { views, interactions, profile, followers, viewsByContent, topViews, topInteractions }
}

function compactDashboard(username, timeframe, payloads) {
  const viewsNode = accountNode(payloads.views)
  const interactionsNode = accountNode(payloads.interactions)
  const profileNode = accountNode(payloads.profile)
  return compactInsights({
    username,
    timeframe,
    views: metricValue(viewsNode.views_current_period),
    viewers: metricValue(viewsNode.viewers_current_period),
    reach: metricValue(viewsNode.reach_current_period),
    interactions: metricValue(interactionsNode.total_interactions),
    accountsEngaged: metricValue(interactionsNode.engaged_accounts),
    profileVisits: metricValue(profileNode.profile_visits_count),
    bioLinkClicks: metricValue(profileNode.bio_link_clicks),
    followers: payloads.followers?.data?.userInfo?.follower_count ?? 0,
    viewsByType: viewsByTypeFromResults(
      accountNode(payloads.viewsByContent).views_by_media_and_follow_types?.results,
    ),
    topContent: mergeTopContent(
      payloads.topViews?.data?.user?.business_manager?.top_views_media?.nodes,
      payloads.topInteractions?.data?.user?.business_manager?.top_interacted_media?.nodes,
    ),
  })
}

async function loadDashboard(url, { timeframe, userId, nowMs }, opts) {
  const session = await loadIgPage(url, opts)
  const payloads = await queryDashboard(session, userId, insightsPeriod(timeframe, nowMs), opts)
  return compactDashboard(session.channel, timeframe, payloads)
}

/** Professional dashboard for the signed-in web account.
 * Polariz hopper 2026-12-13: GraphQL PolarisAccountInsights* on /accounts/insights/.
 * @example await fetchInsights({ timeframe: 30, fetchImpl, configPath, env: {} })
 */
export async function fetchInsights(args = {}) {
  const timeframe = asTimeframe(args.timeframe)
  const opts = { fetchImpl: args.fetchImpl, configPath: args.configPath, env: args.env }
  const auth = await requireIgAuth(opts)
  const userId = dsUserIdFromCookie(auth.cookie)
  if (!userId) throw new Error('ds_user_id ausente no cookie')
  const url = `${IG_ORIGIN}/accounts/insights/?timeframe=${timeframe}`
  try {
    return await loadDashboard(url, { timeframe, userId, nowMs: args.nowMs }, opts)
  } catch (error) {
    return wrapNetwork(error, url)
  }
}
