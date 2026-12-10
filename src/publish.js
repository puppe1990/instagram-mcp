import { igRest, loadIgPage, wrapNetwork } from './client.js'
import { compactPublished } from './compact.js'
import {
  CLIPS_POLL_ATTEMPTS,
  CLIPS_POLL_MS,
  IG_ORIGIN,
  MEDIA_CONFIGURE_PATH,
  MEDIA_CONFIGURE_TO_CLIPS_PATH,
  SESSION_EXPIRED_MESSAGE,
} from './constants.js'
import { fetchProfilePosts } from './posts.js'

function requireUploadId(uploadId) {
  const value = String(uploadId ?? '').trim()
  if (!value) throw new Error('uploadId é obrigatório')
  return value
}

function configureBody({ uploadId, caption, disableComments, session }) {
  const params = new URLSearchParams()
  params.set('archive_only', 'false')
  params.set('caption', caption == null ? '' : String(caption))
  params.set('clips_share_preview_to_feed', '1')
  params.set('disable_comments', disableComments ? '1' : '0')
  params.set('disable_oa_reuse', 'false')
  params.set('like_and_view_counts_disabled', '0')
  params.set('media_share_flow', 'creation_flow')
  params.set('source_type', 'library')
  params.set('upload_id', uploadId)
  params.set('video_subtitles_enabled', '0')
  params.set('jazoest', session.jazoest || '')
  params.set('fb_dtsg', session.dtsg || '')
  return params.toString()
}

const CLIPS_SIGNED_KEYS = [
  'archive_only',
  'caption',
  'clips_share_preview_to_feed',
  'disable_comments',
  'disable_oa_reuse',
  'like_and_view_counts_disabled',
  'media_share_flow',
  'source_type',
  'upload_id',
  'video_subtitles_enabled',
]

function configureClipsBody(args) {
  const params = new URLSearchParams(configureBody(args))
  params.set('lsd', args.session.lsd || '')
  const signed = {}
  for (const key of CLIPS_SIGNED_KEYS) signed[key] = params.get(key)
  params.set('signed_body', `SIGNATURE.${JSON.stringify(signed)}`)
  return params.toString()
}

function transcodePending(payload) {
  const blob = `${payload?.message || ''} ${payload?.error_type || ''}`
  return /transcode|not finished|processing this video/i.test(blob)
}

function clipsConfigureError(payload) {
  if (payload?.status === 'fail') {
    return `não foi possível publicar: ${payload.message || payload.status}`
  }
  return `não foi possível publicar: configure_to_clips sem media.code (status=${payload?.status ?? 'undefined'})`
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function configureClipsOnce({ body, session, opts }) {
  return igRest({
    method: 'POST',
    path: MEDIA_CONFIGURE_TO_CLIPS_PATH,
    body,
    session,
    opts,
  })
}

async function pollConfigureClips({
  uploadId,
  caption,
  disableComments,
  session,
  opts,
  sleepImpl,
  pollAttempts,
  pollMs,
}) {
  const body = configureClipsBody({ uploadId, caption, disableComments, session })
  for (let attempt = 0; attempt < pollAttempts; attempt += 1) {
    const payload = await configureClipsOnce({ body, session, opts })
    if (payload?.media?.code) return payload
    if (!transcodePending(payload)) throw new Error(clipsConfigureError(payload))
    if (attempt + 1 < pollAttempts) await sleepImpl(pollMs)
  }
  return null
}

function publishedFromGrid(post, caption) {
  return compactPublished({
    shortcode: post.shortcode,
    mediaId: post.mediaId,
    caption,
    productType: 'clips',
  })
}

async function matchingClipsPost({ caption, lookupPosts, opts }) {
  if (!lookupPosts) return null
  const text = String(caption || '').trim()
  if (!text) return null
  try {
    const grid = await lookupPosts('', { ...opts, limit: 12 })
    const posts = grid?.posts || []
    return (
      posts.find(
        (post) => post.productType === 'clips' && String(post.caption || '').trim() === text,
      ) || null
    )
  } catch (error) {
    if (error?.message === SESSION_EXPIRED_MESSAGE) throw error
    return null
  }
}

function pendingClips({ uploadId, caption }) {
  return {
    pending: true,
    uploadId,
    caption,
    productType: 'clips',
    message: 'transcode ainda em andamento — não republicar o mesmo uploadId; confira com ig_posts',
  }
}

function publishedFrom(payload, caption) {
  if (payload?.status && payload.status !== 'ok') {
    throw new Error(`não foi possível publicar: ${payload.message || payload.status}`)
  }
  const media = payload?.media || {}
  return compactPublished({
    shortcode: media.code,
    mediaId: media.pk,
    caption,
    productType: media.product_type || 'feed',
  })
}

async function configureClipsSession({
  uploadId,
  caption,
  disableComments,
  opts,
  url,
  sleepImpl,
  pollAttempts,
  pollMs,
}) {
  const session = await loadIgPage(url, opts)
  return pollConfigureClips({
    uploadId,
    caption,
    disableComments,
    session,
    opts,
    sleepImpl,
    pollAttempts,
    pollMs,
  })
}

/** Configure a ruploaded photo as a feed post.
 * @example await publishFeed({ uploadId, caption, fetchImpl, configPath, env: {} })
 */
export async function publishFeed({
  uploadId,
  caption,
  disableComments,
  fetchImpl,
  configPath,
  env,
} = {}) {
  const id = requireUploadId(uploadId)
  const text = caption == null ? '' : String(caption)
  const opts = { fetchImpl, configPath, env }
  const url = `${IG_ORIGIN}/`
  try {
    const session = await loadIgPage(url, opts)
    const payload = await igRest({
      method: 'POST',
      path: MEDIA_CONFIGURE_PATH,
      body: configureBody({ uploadId: id, caption: text, disableComments, session }),
      session,
      opts,
    })
    return publishedFrom(payload, text)
  } catch (error) {
    wrapNetwork(error, url)
  }
}

/** Configure a ruploaded mp4 as a reel. Polls until transcode yields media.code.
 * @example await publishClips({ uploadId, caption, fetchImpl, configPath, env: {} })
 */
export async function publishClips({
  uploadId,
  caption,
  disableComments,
  fetchImpl,
  configPath,
  env,
  sleepImpl = sleep,
  pollAttempts = CLIPS_POLL_ATTEMPTS,
  pollMs = CLIPS_POLL_MS,
  lookupPosts = fetchProfilePosts,
} = {}) {
  const id = requireUploadId(uploadId)
  const text = caption == null ? '' : String(caption)
  const opts = { fetchImpl, configPath, env }
  const url = `${IG_ORIGIN}/`
  const existing = await matchingClipsPost({ caption: text, lookupPosts, opts })
  if (existing) return publishedFromGrid(existing, text)
  try {
    const payload = await configureClipsSession({
      uploadId: id,
      caption: text,
      disableComments,
      opts,
      url,
      sleepImpl,
      pollAttempts,
      pollMs,
    })
    if (payload) return publishedFrom(payload, text)
  } catch (error) {
    wrapNetwork(error, url)
  }
  const late = await matchingClipsPost({ caption: text, lookupPosts, opts })
  if (late) return publishedFromGrid(late, text)
  return pendingClips({ uploadId: id, caption: text })
}
