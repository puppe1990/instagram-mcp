import { igRest, loadIgPage, wrapNetwork } from './client.js'
import { compactPublished } from './compact.js'
import { IG_ORIGIN, MEDIA_CONFIGURE_PATH } from './constants.js'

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
