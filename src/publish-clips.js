import { igRest, loadIgPage } from './client.js'
import { configureClipsBody, requireUploadId } from './configure-body.js'
import {
  CLIPS_POLL_ATTEMPTS,
  CLIPS_POLL_MS,
  IG_ORIGIN,
  MEDIA_CONFIGURE_TO_CLIPS_PATH,
  SESSION_EXPIRED_MESSAGE,
} from './constants.js'
import { wrapNetwork } from './ig-http.js'
import { fetchProfilePosts } from './posts.js'
import { pendingClips, publishedClipsFromGrid, publishedFromConfigure } from './publish-result.js'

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

async function tryConfigureClips({ url, opts, ...poll }) {
  try {
    const session = await loadIgPage(url, opts)
    return pollConfigureClips({ ...poll, session, opts })
  } catch (error) {
    wrapNetwork(error, url)
  }
}

function clipsOpts(args) {
  return {
    fetchImpl: args.fetchImpl,
    configPath: args.configPath,
    env: args.env,
  }
}

function clipsPollArgs(args, { id, text, opts }) {
  return {
    uploadId: id,
    caption: text,
    disableComments: args.disableComments,
    opts,
    url: `${IG_ORIGIN}/`,
    sleepImpl: args.sleepImpl ?? sleep,
    pollAttempts: args.pollAttempts ?? CLIPS_POLL_ATTEMPTS,
    pollMs: args.pollMs ?? CLIPS_POLL_MS,
  }
}

/** Configure a ruploaded mp4 as a reel. Polls until transcode yields media.code.
 * Pending only on transcode / not-finished / processing. `{status:ok}` without
 * media.code is an error. Timeout looks up the grid by exact caption.
 * @example await publishClips({ uploadId, caption, fetchImpl, configPath, env: {} })
 */
export async function publishClips(args = {}) {
  const id = requireUploadId(args.uploadId)
  const text = args.caption == null ? '' : String(args.caption)
  const opts = clipsOpts(args)
  const lookup = { caption: text, lookupPosts: args.lookupPosts ?? fetchProfilePosts, opts }
  const existing = await matchingClipsPost(lookup)
  if (existing) return publishedClipsFromGrid(existing, text)
  const payload = await tryConfigureClips(clipsPollArgs(args, { id, text, opts }))
  if (payload) return publishedFromConfigure(payload, text)
  const late = await matchingClipsPost(lookup)
  if (late) return publishedClipsFromGrid(late, text)
  return pendingClips({ uploadId: id, caption: text })
}
