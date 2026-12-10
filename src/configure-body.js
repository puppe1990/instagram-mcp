function configureFields({ uploadId, caption, disableComments, session }) {
  return {
    archive_only: 'false',
    caption: caption == null ? '' : String(caption),
    clips_share_preview_to_feed: '1',
    disable_comments: disableComments ? '1' : '0',
    disable_oa_reuse: 'false',
    like_and_view_counts_disabled: '0',
    media_share_flow: 'creation_flow',
    source_type: 'library',
    upload_id: uploadId,
    video_subtitles_enabled: '0',
    jazoest: session.jazoest || '',
    fb_dtsg: session.dtsg || '',
  }
}

/** Form body for POST /api/v1/media/configure/.
 * @example configureBody({ uploadId, caption, session })
 */
export function configureBody(args) {
  return new URLSearchParams(configureFields(args)).toString()
}

export function requireUploadId(uploadId) {
  const value = String(uploadId ?? '').trim()
  if (!value) throw new Error('uploadId é obrigatório')
  return value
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

/** Polariz 2026-12-10: signed_body is the literal prefix SIGNATURE. plus JSON, not HMAC.
 * @example configureClipsBody({ uploadId, caption, session })
 */
export function configureClipsBody(args) {
  const params = new URLSearchParams(configureFields(args))
  params.set('lsd', args.session.lsd || '')
  const signed = {}
  for (const key of CLIPS_SIGNED_KEYS) signed[key] = params.get(key)
  params.set('signed_body', `SIGNATURE.${JSON.stringify(signed)}`)
  return params.toString()
}
