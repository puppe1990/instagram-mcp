import { compactPublished } from './compact.js'

/** Map a configure / configure_to_clips payload to the compact published post.
 * @example publishedFromConfigure(payload, caption)
 */
export function publishedFromConfigure(payload, caption) {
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

export function publishedClipsFromGrid(post, caption) {
  return compactPublished({
    shortcode: post.shortcode,
    mediaId: post.mediaId,
    caption,
    productType: 'clips',
  })
}

export function pendingClips({ uploadId, caption }) {
  return {
    pending: true,
    uploadId,
    caption,
    productType: 'clips',
    message: 'transcode ainda em andamento — não republicar o mesmo uploadId; confira com ig_posts',
  }
}
