import { igGraphql, loadIgPage } from './client.js'
import { wrapNetwork } from './ig-http.js'
import { POST_PAGE_SIZE, POST_RELAY_FLAGS } from './constants.js'
import { fetchMe } from './me.js'
import { invalidProfile, parseProfile } from './profile.js'
import { profileUrl } from './shortcode.js'

function connectionOf(payload) {
  return payload?.data?.xdt_api__v1__feed__user_timeline_graphql_connection
}

function postUrl(node) {
  const code = node?.code || ''
  if (node?.product_type === 'clips') return `https://www.instagram.com/reels/${code}/`
  return `https://www.instagram.com/p/${code}/`
}

function mapNode(node) {
  return {
    shortcode: node?.code || '',
    mediaId: String(node?.pk || ''),
    url: postUrl(node),
    caption: node?.caption?.text || '',
    takenAt: node?.taken_at ?? null,
    commentCount: node?.comment_count ?? null,
    likeCount: node?.like_count ?? null,
    viewCount: node?.view_count ?? null,
    carouselCount: node?.carousel_media_count || null,
    productType: node?.product_type || 'feed',
  }
}

function edgesOf(connection) {
  return (connection?.edges || []).map((edge) => mapNode(edge.node))
}

function gridData() {
  return {
    count: POST_PAGE_SIZE,
    include_reel_media_seen_timestamp: true,
    include_relationship_info: true,
    latest_besties_reel_media: true,
    latest_reel_media: true,
  }
}

function postsVariables(username) {
  return { data: gridData(), username, ...POST_RELAY_FLAGS }
}

function pageVariables(username, cursor) {
  return {
    after: cursor,
    before: null,
    data: gridData(),
    first: POST_PAGE_SIZE,
    include_multi_captions: true,
    last: null,
    pass_links_in_media_enabled: false,
    pass_product_tag_indicator_enabled: true,
    username,
    ...POST_RELAY_FLAGS,
  }
}

async function collectPosts(session, username, limit, opts) {
  const first = await igGraphql('posts', postsVariables(username), session, opts)
  let connection = connectionOf(first)
  const posts = edgesOf(connection)
  let cursor = connection?.page_info?.end_cursor
  let hasNext = connection?.page_info?.has_next_page === true

  while (posts.length < limit && hasNext && cursor) {
    const page = await igGraphql('postsPage', pageVariables(username, cursor), session, opts)
    connection = connectionOf(page)
    posts.push(...edgesOf(connection))
    cursor = connection?.page_info?.end_cursor
    hasNext = connection?.page_info?.has_next_page === true && Boolean(cursor)
  }

  return { posts, hasNext }
}

async function resolveUsername(input, opts) {
  const raw = String(input ?? '').trim()
  if (!raw) {
    const me = await fetchMe(opts)
    return me.username
  }
  const username = parseProfile(raw)
  if (!username) throw invalidProfile(input)
  return username
}

/** List a profile grid. Empty url uses the signed-in account.
 * @example await fetchProfilePosts('@purplestockapp', { fetchImpl, configPath, env: {} })
 */
export async function fetchProfilePosts(input, opts = {}) {
  const username = await resolveUsername(input, opts)
  const limit = opts.limit == null ? Number.POSITIVE_INFINITY : Number(opts.limit)
  const url = profileUrl(username)
  try {
    const session = await loadIgPage(url, opts)
    const { posts, hasNext } = await collectPosts(session, username, limit, opts)
    const truncated = posts.length > limit || hasNext
    const collected = posts.slice(0, Number.isFinite(limit) ? limit : posts.length)
    return { username, url, posts: collected, truncated }
  } catch (error) {
    wrapNetwork(error, url)
  }
}
