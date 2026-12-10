import { igRest, loadIgPage } from './client.js'
import { configureBody, requireUploadId } from './configure-body.js'
import { IG_ORIGIN, MEDIA_CONFIGURE_PATH } from './constants.js'
import { wrapNetwork } from './ig-http.js'
import { publishedFromConfigure } from './publish-result.js'

export { publishClips } from './publish-clips.js'

async function postFeedConfigure({ id, text, disableComments, opts, url }) {
  const session = await loadIgPage(url, opts)
  return igRest({
    method: 'POST',
    path: MEDIA_CONFIGURE_PATH,
    body: configureBody({ uploadId: id, caption: text, disableComments, session }),
    session,
    opts,
  })
}

/** Configure a ruploaded photo as a feed post.
 * @example await publishFeed({ uploadId, caption, fetchImpl, configPath, env: {} })
 */
export async function publishFeed(args = {}) {
  const id = requireUploadId(args.uploadId)
  const text = args.caption == null ? '' : String(args.caption)
  const opts = { fetchImpl: args.fetchImpl, configPath: args.configPath, env: args.env }
  const url = `${IG_ORIGIN}/`
  try {
    const payload = await postFeedConfigure({
      id,
      text,
      disableComments: args.disableComments,
      opts,
      url,
    })
    return publishedFromConfigure(payload, text)
  } catch (error) {
    wrapNetwork(error, url)
  }
}
