import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { faker } from '@faker-js/faker'

import { FRIENDLY } from '../src/constants.js'

faker.seed(20261209)

/** 1×1 PNG (IHDR at byte 16). */
export const PNG_1X1 = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
)

/** SOF0 JPEG 1080×1080 (parser only; not a full image). */
export const JPEG_1080 = Buffer.from('ffd8ffc00011080438043803012200021101031101ffd9', 'hex')

/** SOF0 JPEG 1080×1920 (width×height) for 9:16 reel covers. */
export const JPEG_1080x1920 = Buffer.from('ffd8ffc00011080780043803012200021101031101ffd9', 'hex')

function mp4Box(type, payload) {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.concat(payload)
  const buf = Buffer.alloc(8 + body.length)
  buf.writeUInt32BE(buf.length, 0)
  buf.write(type, 4, 4, 'ascii')
  body.copy(buf, 8)
  return buf
}

/** Minimal ftyp+moov mp4 with tkhd 16.16 size and mdhd duration. */
export function fakeMp4({
  width = 1920,
  height = 1080,
  durationMs = 35749,
  timescale = 1000,
} = {}) {
  const tkhd = Buffer.alloc(84)
  tkhd.writeUInt32BE(width << 16, 76)
  tkhd.writeUInt32BE(height << 16, 80)
  const mdhd = Buffer.alloc(24)
  mdhd.writeUInt32BE(timescale, 12)
  mdhd.writeUInt32BE(durationMs, 16)
  return Buffer.concat([
    mp4Box('ftyp', Buffer.from('isom\x00\x00\x00\x00mp41')),
    mp4Box('moov', [
      mp4Box('trak', [mp4Box('tkhd', tkhd), mp4Box('mdia', [mp4Box('mdhd', mdhd)])]),
    ]),
  ])
}

export const MP4_1920 = fakeMp4()

export async function writeIgConfig(payload) {
  const dir = await mkdtemp(join(tmpdir(), 'ig-mcp-'))
  const configPath = join(dir, 'config.json')
  await writeFile(configPath, `${JSON.stringify(payload)}\n`, { mode: 0o600 })
  return configPath
}

export function fakeUsername() {
  return (
    faker.internet
      .username()
      .toLowerCase()
      .replace(/[^a-z0-9._]/g, '')
      .slice(0, 20) || 'iguser'
  )
}

export function feedNode(overrides = {}) {
  const code = overrides.code ?? faker.string.alphanumeric({ length: 11 })
  const pk = overrides.pk ?? String(faker.number.int({ min: 1e12, max: 9e15 }))
  return {
    code,
    pk,
    id: overrides.id ?? `${pk}_1`,
    caption: { text: overrides.caption ?? faker.lorem.sentence() },
    taken_at: overrides.taken_at ?? 1775685601,
    product_type: overrides.product_type ?? 'feed',
    media_type: overrides.media_type ?? 1,
    comment_count: overrides.comment_count ?? 0,
    like_count: overrides.like_count ?? 0,
    view_count: overrides.view_count ?? null,
    carousel_media_count: overrides.carousel_media_count ?? 0,
    user: {
      pk: overrides.userId ?? '62714346209',
      username: overrides.username ?? 'purplestockapp',
    },
  }
}

/** /api/v1/media/{id}/info/ item (NL capture 2026-12-14). */
export function mediaNode(overrides = {}) {
  return {
    code: overrides.code ?? 'DgtW8njyCTu',
    pk: overrides.pk ?? '4047992562744042734',
    media_type: overrides.media_type ?? 1,
    product_type: overrides.product_type ?? 'feed',
    taken_at: overrides.taken_at ?? 1796778343,
    like_count: overrides.like_count ?? 5,
    comment_count: overrides.comment_count ?? 0,
    play_count: overrides.play_count ?? null,
    ig_play_count: overrides.ig_play_count ?? null,
    carousel_media_count: overrides.carousel_media_count ?? 0,
    caption: { text: overrides.caption ?? faker.lorem.sentence() },
    image_versions2: {
      candidates: [
        { url: overrides.image ?? 'https://instagram.test/media.jpg', width: 1080, height: 1350 },
      ],
    },
    user: {
      pk: overrides.userId ?? '62714346209',
      username: overrides.username ?? 'purplestockapp',
    },
  }
}

export function mediaInfoPayload(item = mediaNode()) {
  return { items: [item], num_results: 1, more_available: false, status: 'ok' }
}

export function feedPayload(nodes, { cursor = null, hasNext = false } = {}) {
  return {
    data: {
      xdt_api__v1__feed__user_timeline_graphql_connection: {
        edges: nodes.map((node) => ({ node })),
        page_info: {
          end_cursor: cursor,
          has_next_page: hasNext,
          has_previous_page: false,
          start_cursor: null,
        },
      },
    },
  }
}

export function formDataPayload(overrides = {}) {
  return {
    form_data: {
      username: overrides.username ?? 'purplestockapp',
      first_name: overrides.first_name ?? 'Purple Stock',
      biography: overrides.biography ?? 'Sistema de estoque com QR code.',
      external_url: overrides.external_url ?? '',
      email: overrides.email ?? 'secret@example.com',
      phone_number: overrides.phone_number ?? '+5511995597242',
      chaining_enabled: overrides.chaining_enabled ?? true,
    },
    status: 'ok',
  }
}

export function configurePayload(overrides = {}) {
  return {
    status: 'ok',
    media: {
      code: overrides.code ?? 'DgtW8njyCTu',
      pk: overrides.pk ?? '4047992562744042734',
      product_type: overrides.product_type ?? 'feed',
      caption: { text: overrides.caption ?? 'oi' },
    },
  }
}

function insightsMetric(value) {
  return { results: [{ value }] }
}

function insightsAccountUser(node) {
  return {
    data: {
      user: {
        __typename: 'XFBInstagramUserV2',
        business_manager: { account_insights_node: node },
        id: '17841437916403685',
      },
    },
  }
}

/** Polariz Account Insights ViewsQuery (hopper 2026-12-13). */
export function insightsViewsPayload({ views = 0, viewers = 0, reach = 0 } = {}) {
  return insightsAccountUser({
    views_current_period: insightsMetric(views),
    viewers_current_period: insightsMetric(viewers),
    reach_current_period: insightsMetric(reach),
    views_by_follow_type: { results: [] },
    ccp_views_current_period: insightsMetric(0),
    fb_views_current_period: insightsMetric(0),
    has_fb_crossposted_media: false,
  })
}

export function insightsInteractionsPayload({ interactions = 0, accountsEngaged = 0 } = {}) {
  return insightsAccountUser({
    total_interactions: insightsMetric(interactions),
    engaged_accounts: insightsMetric(accountsEngaged),
    interacted_accounts_by_follow_type: { results: [] },
  })
}

export function insightsProfilePayload({ profileVisits = 0, bioLinkClicks = 0 } = {}) {
  return insightsAccountUser({
    profile_visits_count: insightsMetric(profileVisits),
    bio_link_clicks: insightsMetric(bioLinkClicks),
    contact_button_clicks: { results: [] },
  })
}

export function insightsFollowersPayload({ followers = 1, userId = '37709487880' } = {}) {
  return { data: { userInfo: { follower_count: followers, id: userId } } }
}

export function insightsViewsByContentPayload(results = []) {
  return insightsAccountUser({ views_by_media_and_follow_types: { results } })
}

export function insightsInteractionsByContentPayload(results = []) {
  return insightsAccountUser({ total_interactions_by_media_type: { results } })
}

export function insightsTopMediaNode({
  mediaId = '4051318812682139537',
  productType = 'CLIPS',
  creationTime = 1797174882,
  views = 3,
  accountsEngaged = 0,
} = {}) {
  return {
    ad_media: null,
    instagram_media_id: mediaId,
    creation_time: creationTime,
    instagram_media_product_type: productType,
    image: { uri: 'https://scontent.cdninstagram.com/secret-thumb.jpg' },
    umapi_views_count: { value: { results: [{ total_value: views }] } },
    interacted_accounts: { value: { results: [{ total_value: accountsEngaged }] } },
    id: '17960228724325659',
  }
}

export function insightsTopViewsPayload(nodes) {
  return {
    data: {
      user: {
        __typename: 'XFBInstagramUserV2',
        business_manager: { top_views_media: { nodes } },
        id: '17841437916403685',
      },
    },
  }
}

export function insightsTopInteractionsPayload(nodes) {
  return {
    data: {
      user: {
        __typename: 'XFBInstagramUserV2',
        business_manager: { top_interacted_media: { nodes } },
        id: '17841437916403685',
      },
    },
  }
}

export function insightsRoutes(overrides = {}) {
  const node = insightsTopMediaNode()
  return {
    insightsViews: insightsViewsPayload({ views: 30, viewers: 9, reach: 8 }),
    insightsInteractions: insightsInteractionsPayload({
      interactions: 5,
      accountsEngaged: 2,
    }),
    insightsProfile: insightsProfilePayload({ profileVisits: 7, bioLinkClicks: 1 }),
    insightsFollowers: insightsFollowersPayload({ followers: 5 }),
    insightsViewsByContent: insightsViewsByContentPayload([
      { dimension_values: ['CLIPS'], value: 24 },
      { dimension_values: ['FEED'], value: 6 },
    ]),
    insightsInteractionsByContent: insightsInteractionsByContentPayload([]),
    insightsTopViews: insightsTopViewsPayload([node]),
    insightsTopInteractions: insightsTopInteractionsPayload([node]),
    ...overrides,
  }
}

export function homeHtml({
  csrf = 'testcsrf',
  lsd = 'testlsd',
  dtsg = 'AQzTestToken',
  title = 'Instagram',
  username = 'purplestockapp',
  description = '',
  image = '',
  ogUrl = '',
  rolloutHash = '1058010724',
  claim = 'hmac.TESTCLAIM',
  extra = '',
} = {}) {
  const ogImage = image ? `<meta property="og:image" content="${image}">` : ''
  const ogUrlTag = ogUrl ? `<meta property="og:url" content="${ogUrl}">` : ''
  const ogDesc = description ? `<meta property="og:description" content="${description}">` : ''
  return `<!doctype html>
<html>
<head>
<meta property="og:title" content="${title}">
${ogDesc}
${ogImage}
${ogUrlTag}
</head>
<body>
<script>
({"csrf_token":"${csrf}"});
({"LSD",[],{"token":"${lsd}"}});
({"DTSGInitialData",[],{"token":"${dtsg}"}});
({"rollout_hash":"${rolloutHash}"});
({"claim":"${claim}"});
({"owner":{"id":"62714346209","username":"${username}"}});
${extra}
</script>
</body>
</html>`
}

export function mediaHtml({
  shortcode = 'DgtW8njyCTu',
  pk = '4047992562744042734',
  caption = 'Purple Stock é o sistema de estoque com QR code.',
  username = 'purplestockapp',
} = {}) {
  const quoted = caption.replace(/"/g, '&quot;')
  return homeHtml({
    username,
    title: `${username} on Instagram: &quot;${quoted}&quot;`,
    description: quoted,
    image: 'https://instagram.test/p.jpg',
    ogUrl: `https://www.instagram.com/p/${shortcode}/`,
    extra: `({"code":"${shortcode}","pk":"${pk}","product_type":"feed"});`,
  })
}

export function ssoUsersPayload(accounts, extra = {}) {
  return {
    igAccounts: accounts.map((row) => ({
      userId: row.userId,
      username: row.username,
      profilePictureUrl: row.profilePictureUrl ?? 'https://instagram.test/pic.jpg',
      is2faBypassEligible: row.is2faBypassEligible ?? false,
    })),
    fbAccount: extra.fbAccount ?? {
      obfuscated_account_id: '1',
      display_name: 'Secret Face',
      sso_login_available: true,
    },
    status: extra.status ?? 'ok',
  }
}

export function ssoLoginPayload(overrides = {}) {
  return {
    authenticated: overrides.authenticated ?? true,
    failure_message: overrides.failure_message ?? null,
    status: overrides.status ?? 'ok',
  }
}

/** GraphQL PolarisUserActionSetProfilePicMutation (Brave hopper 2026-12-13). */
export function profilePicPayload(overrides = {}) {
  return {
    data: {
      xdt_user_action_set_profile_pic: {
        user: {
          username: overrides.username ?? 'purplestockapp',
          pk: overrides.pk ?? '62714346209',
          profile_pic_url: overrides.profile_pic_url ?? 'https://instagram.test/pic.jpg',
        },
      },
    },
    status: 'ok',
  }
}

export function setCookieResponse(body, cookies, status = 200) {
  const headers = new Headers({ 'content-type': 'application/json' })
  for (const line of cookies) headers.append('set-cookie', line)
  return new Response(JSON.stringify(body), { status, headers })
}

export function jsonResponse(body, status = 200) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

export function htmlResponse(html, { status = 200, url, headers } = {}) {
  const response = new Response(html, {
    status,
    headers: { 'content-type': 'text/html', ...(headers || {}) },
  })
  if (url) Object.defineProperty(response, 'url', { value: url })
  return response
}

function payloadFor(kind, routes, ctx) {
  const value = routes[kind]
  if (typeof value === 'function') return value(ctx)
  return value
}

/** Fake Instagram web. Routes GET HTML, REST v1, GraphQL, rupload.
 * @example igFetchFake({ html, me, posts, rupload, configure, edit })
 */
export function igFetchFake(routes = {}) {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    const parsed = new URL(String(url))
    const method = (init.method || 'GET').toUpperCase()
    const params =
      typeof init.body === 'string' ? new URLSearchParams(init.body) : new URLSearchParams()
    const friendly = params.get('fb_api_req_friendly_name')
    const variables = params.get('variables') ? JSON.parse(params.get('variables')) : {}
    const ctx = { method, parsed, init, friendly, variables, params, headers: init.headers || {} }
    calls.push(ctx)
    if (parsed.hostname === 'i.instagram.com' && parsed.pathname.startsWith('/rupload_igvideo/')) {
      if (method === 'GET') {
        const payload = routes.ruploadVideoOffset ?? { dc: 'test', offset: 0 }
        if (payload instanceof Response) return payload
        return jsonResponse(payload)
      }
      const payload = routes.ruploadVideo ?? { media_id: '1630118381766889', status: 'ok' }
      if (payload instanceof Response) return payload
      return jsonResponse(payload)
    }
    if (parsed.hostname === 'i.instagram.com' && parsed.pathname.startsWith('/rupload_igphoto/')) {
      const payload = routes.rupload ?? { upload_id: '1796778338666', status: 'ok' }
      if (payload instanceof Response) return payload
      return jsonResponse(payload)
    }
    if (method === 'GET' && parsed.pathname.includes('web_form_data')) {
      const payload = routes.me ?? formDataPayload()
      if (payload instanceof Response) return payload
      return jsonResponse(payload)
    }
    const mediaInfoId = parsed.pathname.match(/^\/api\/v1\/media\/(\d+)\/info\/$/)?.[1]
    if (method === 'GET' && mediaInfoId) {
      const payload = payloadFor('mediaInfo', routes, { ...ctx, mediaId: mediaInfoId })
      if (payload == null) return jsonResponse({ error: 'unexpected media info' }, 599)
      if (payload instanceof Response) return payload
      return jsonResponse(payload)
    }
    if (method === 'GET') {
      if (routes.htmlResponse) return routes.htmlResponse(ctx)
      return htmlResponse(routes.html ?? homeHtml(), {
        url: String(url),
        headers: routes.htmlHeaders,
      })
    }
    if (parsed.pathname === '/api/graphql') {
      const kind = Object.keys(FRIENDLY).find((key) => FRIENDLY[key] === friendly)
      const payload = payloadFor(kind, routes, ctx)
      if (payload == null) return jsonResponse({ error: `unexpected ${friendly}` }, 599)
      if (payload instanceof Response) return payload
      return jsonResponse(typeof payload === 'string' ? payload : payload)
    }
    if (parsed.pathname === '/api/v1/media/configure/') {
      const payload = routes.configure ?? configurePayload()
      if (payload instanceof Response) return payload
      return jsonResponse(payload)
    }
    if (parsed.pathname === '/api/v1/media/configure_to_clips/') {
      const payload = payloadFor('configureClips', routes, ctx)
      if (payload == null) return jsonResponse({ error: 'unexpected configure_to_clips' }, 599)
      if (payload instanceof Response) return payload
      return jsonResponse(payload)
    }
    if (parsed.pathname === '/api/v1/web/accounts/edit/') {
      const payload = routes.edit ?? { status: 'ok' }
      if (payload instanceof Response) return payload
      return jsonResponse(payload)
    }
    if (parsed.pathname === '/api/v1/web/fxcal/ig_sso_users/') {
      const payload = payloadFor('ssoUsers', routes, ctx)
      if (payload == null) return jsonResponse({ error: 'unexpected sso_users' }, 599)
      if (payload instanceof Response) return payload
      return jsonResponse(payload)
    }
    if (parsed.pathname === '/api/v1/web/fxcal/ig_sso_login/') {
      const payload = payloadFor('ssoLogin', routes, ctx)
      if (payload == null) return jsonResponse({ error: 'unexpected sso_login' }, 599)
      if (payload instanceof Response) return payload
      return jsonResponse(payload)
    }
    if (parsed.pathname === '/api/v1/business/account/convert_account/') {
      const payload = payloadFor('convert', routes, ctx)
      if (payload == null) return jsonResponse({ error: 'unexpected convert_account' }, 599)
      if (payload instanceof Response) return payload
      return jsonResponse(payload)
    }
    return jsonResponse({ error: `unexpected ${method} ${parsed.pathname}` }, 599)
  }
  fetchImpl.calls = calls
  return fetchImpl
}

export function threadOpts(fetchImpl, configPath) {
  return { fetchImpl, configPath, env: {} }
}
