import { fetchAccounts } from './accounts.js'
import { convertAccount } from './convert.js'
import { fetchInsights } from './insights.js'
import { uploadFeedImage } from './image.js'
import { fetchMedia } from './media.js'
import { fetchMe } from './me.js'
import { fetchProfilePosts } from './posts.js'
import { editProfile } from './profile-edit.js'
import { uploadProfilePic } from './profile-pic.js'
import { publishClips, publishFeed } from './publish.js'
import { switchAccount } from './switch.js'
import { uploadClipsVideo } from './video.js'

function deps(opts) {
  return {
    fetchImpl: opts.fetchImpl,
    configPath: opts.configPath,
    env: opts.env,
  }
}

/** Signed-in account.
 * @example await igMe({}, opts)
 */
export async function igMe(_args, opts = {}) {
  return fetchMe(deps(opts))
}

/** Linked Instagram handles (Switch accounts).
 * @example await igAccounts({}, opts)
 */
export async function igAccounts(_args, opts = {}) {
  return fetchAccounts(deps(opts))
}

/** Switch the web cookie among linked handles. Explicit switch only.
 * @example await igSwitch({ username: 'hora_solar' }, opts)
 */
export async function igSwitch(args, opts = {}) {
  return switchAccount({ username: args.username, ...deps(opts) })
}

/** Convert the signed-in account to Business or Creator. Explicit convert only.
 * @example await igConvert({ accountType: 'business', categoryId: '2211' }, opts)
 */
export async function igConvert(args, opts = {}) {
  return convertAccount({
    accountType: args.accountType,
    categoryId: args.categoryId,
    showCategory: args.showCategory,
    ...deps(opts),
  })
}

/** Professional dashboard for the signed-in account (views, interactions, visits).
 * @example await igInsights({ timeframe: 30 }, opts)
 */
export async function igInsights(args = {}, opts = {}) {
  return fetchInsights({ timeframe: args.timeframe, ...deps(opts) })
}

/** Profile grid. Empty url uses the signed-in account.
 * @example await igPosts({ url: '@purplestockapp' }, opts)
 */
export async function igPosts(args = {}, opts = {}) {
  return fetchProfilePosts(args.url, { ...deps(opts), limit: args.limit })
}

/** One post ficha.
 * @example await igMedia({ url: 'DgtW8njyCTu' }, opts)
 */
export async function igMedia(args, opts = {}) {
  return fetchMedia(args.url, deps(opts))
}

/** Rupload a local jpeg/png. Explicit publish/upload only.
 * @example await igImage({ path: '/tmp/post.jpg' }, opts)
 */
export async function igImage(args, opts = {}) {
  return uploadFeedImage({ filePath: args.path, ...deps(opts) })
}

/** Rupload a local mp4 + optional jpeg cover. Explicit publish/upload only.
 * @example await igVideo({ path: '/tmp/reel.mp4', cover: '/tmp/cover.jpg' }, opts)
 */
export async function igVideo(args, opts = {}) {
  return uploadClipsVideo({
    filePath: args.path,
    coverPath: args.cover,
    ...deps(opts),
  })
}

/** Configure a ruploaded photo or reel. Explicit publish only.
 * @example await igPublish({ uploadId, caption, productType: 'clips' }, opts)
 */
export async function igPublish(args, opts = {}) {
  const payload = {
    uploadId: args.uploadId,
    caption: args.caption,
    disableComments: args.disableComments,
    pollAttempts: args.pollAttempts,
    pollMs: args.pollMs,
    ...deps(opts),
  }
  if (args.productType === 'clips') return publishClips(payload)
  return publishFeed(payload)
}

/** Patch biography/name/username/site. Explicit edit only.
 * @example await igProfileEdit({ biography: 'oi' }, opts)
 */
export async function igProfileEdit(args, opts = {}) {
  return editProfile({ ...args, ...deps(opts) })
}

/** Rupload jpeg/png and set it as the profile photo. Explicit pic change only.
 * @example await igProfilePic({ path: '/tmp/avatar.jpg' }, opts)
 */
export async function igProfilePic(args, opts = {}) {
  return uploadProfilePic({ filePath: args.path, ...deps(opts) })
}
