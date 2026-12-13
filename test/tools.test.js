import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  igAccounts,
  igConvert,
  igImage,
  igInsights,
  igMe,
  igMedia,
  igPosts,
  igProfileEdit,
  igProfilePic,
  igPublish,
  igSwitch,
  igVideo,
} from '../src/tools.js'
import {
  JPEG_1080,
  MP4_1920,
  PNG_1X1,
  configurePayload,
  fakeUsername,
  feedNode,
  feedPayload,
  formDataPayload,
  igFetchFake,
  insightsRoutes,
  mediaHtml,
  profilePicPayload,
  setCookieResponse,
  ssoLoginPayload,
  ssoUsersPayload,
  threadOpts,
  writeIgConfig,
} from './factories.js'

async function deps(fetchImpl) {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=testcsrf; sessionid=s' })
  return threadOpts(fetchImpl, configPath)
}

test('igMe returns the compact signed-in account', async () => {
  const fetchImpl = igFetchFake({ me: formDataPayload() })
  const result = await igMe({}, await deps(fetchImpl))
  assert.equal(result.username, 'purplestockapp')
})

test('igPosts lists the profile grid', async () => {
  const fetchImpl = igFetchFake({
    posts: feedPayload([feedNode({ code: 'DgtW8njyCTu', product_type: 'feed' })]),
  })
  const result = await igPosts({ url: '@purplestockapp' }, await deps(fetchImpl))
  assert.equal(result.posts[0].shortcode, 'DgtW8njyCTu')
})

test('igMedia returns one post ficha', async () => {
  const fetchImpl = igFetchFake({ html: mediaHtml() })
  const result = await igMedia({ url: 'DgtW8njyCTu' }, await deps(fetchImpl))
  assert.equal(result.shortcode, 'DgtW8njyCTu')
  assert.equal(result.mediaId, '4047992562744042734')
})

test('igImage ruploads from a local path via tools', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ig-mcp-tool-'))
  const path = join(dir, 'post.png')
  await writeFile(path, PNG_1X1)
  const fetchImpl = igFetchFake({ rupload: { upload_id: '9', status: 'ok' } })
  const result = await igImage({ path }, await deps(fetchImpl))
  assert.equal(result.uploadId, '9')
  assert.equal(result.mime, 'image/png')
})

test('igPublish publishes with uploadId and caption', async () => {
  const fetchImpl = igFetchFake({ configure: configurePayload({ caption: 'oi' }) })
  const result = await igPublish(
    { uploadId: '1796778338666', caption: 'oi' },
    await deps(fetchImpl),
  )
  assert.equal(result.shortcode, 'DgtW8njyCTu')
})

test('igVideo ruploads a local mp4 via tools', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ig-mcp-tool-vid-'))
  const path = join(dir, 'reel.mp4')
  const cover = join(dir, 'cover.jpg')
  await writeFile(path, MP4_1920)
  await writeFile(cover, JPEG_1080)
  const fetchImpl = igFetchFake({
    rupload: { upload_id: '9', status: 'ok' },
    ruploadVideo: { media_id: '1', status: 'ok' },
  })
  const result = await igVideo({ path, cover }, await deps(fetchImpl))
  assert.equal(result.uploadId, '9')
  assert.equal(result.mime, 'video/mp4')
  assert.equal(result.durationMs, 35749)
})

test('igPublish with productType clips uses configure_to_clips', async () => {
  const fetchImpl = igFetchFake({
    configureClips: configurePayload({
      product_type: 'clips',
      code: 'DgxMwNboRpj',
      pk: '4049073629497989731',
    }),
    posts: feedPayload([]),
  })
  const result = await igPublish(
    { uploadId: '1796907211017', caption: 'reel', productType: 'clips' },
    await deps(fetchImpl),
  )
  assert.equal(result.url, 'https://www.instagram.com/reels/DgxMwNboRpj/')
  assert.equal(result.productType, 'clips')
  assert.equal(
    fetchImpl.calls.some((item) => item.parsed.pathname === '/api/v1/media/configure_to_clips/'),
    true,
  )
})

test('igPublish clips forwards pollAttempts', async () => {
  let n = 0
  const fetchImpl = igFetchFake({
    configureClips: () => {
      n += 1
      return { status: 'fail', message: 'Transcode not finished yet.' }
    },
    posts: feedPayload([]),
  })
  const result = await igPublish(
    {
      uploadId: '1',
      caption: 'reel',
      productType: 'clips',
      pollAttempts: 2,
      pollMs: 1,
    },
    await deps(fetchImpl),
  )
  assert.equal(result.pending, true)
  assert.equal(n, 2)
})

test('igAccounts lists linked handles', async () => {
  const other = fakeUsername()
  const fetchImpl = igFetchFake({
    ssoUsers: ssoUsersPayload([
      { userId: '9', username: other },
      { userId: '62714346209', username: 'purplestockapp' },
    ]),
  })
  const result = await igAccounts({}, await deps(fetchImpl))
  assert.equal(result.current, 'purplestockapp')
  assert.equal(
    result.accounts.some((row) => row.username === other),
    true,
  )
})

test('igConvert converts the signed-in account to business', async () => {
  const fetchImpl = igFetchFake({ convert: { status: 'ok' } })
  const result = await igConvert({ categoryId: '2211' }, await deps(fetchImpl))
  assert.deepEqual(result, {
    username: 'purplestockapp',
    accountType: 'business',
    categoryId: '2211',
    showCategory: true,
    converted: true,
  })
})

test('igInsights returns the professional dashboard compact', async () => {
  const fetchImpl = igFetchFake(insightsRoutes())
  const configPath = await writeIgConfig({
    cookie: 'csrftoken=testcsrf; sessionid=s; ds_user_id=37709487880',
  })
  const result = await igInsights({ timeframe: 30 }, threadOpts(fetchImpl, configPath))
  assert.equal(result.username, 'purplestockapp')
  assert.equal(result.timeframe, 30)
  assert.equal(result.views, 30)
  assert.equal(result.followers, 5)
  assert.equal(result.topContent[0].productType, 'clips')
})

test('igSwitch persists the SSO session cookie', async () => {
  const username = fakeUsername()
  const fetchImpl = igFetchFake({
    ssoLogin: setCookieResponse(ssoLoginPayload(), [
      'sessionid=switchedsess; Path=/',
      'ds_user_id=99; Path=/',
      'csrftoken=newcsrf; Path=/',
    ]),
  })
  const result = await igSwitch({ username }, await deps(fetchImpl))
  assert.deepEqual(result, { username, switched: true })
})

test('igProfileEdit patches biography', async () => {
  const fetchImpl = igFetchFake({ me: formDataPayload(), edit: { status: 'ok' } })
  const result = await igProfileEdit({ biography: 'nova bio' }, await deps(fetchImpl))
  assert.equal(result.biography, 'nova bio')
})

test('igProfilePic ruploads and mutates from a local path via tools', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ig-mcp-tool-pic-'))
  const path = join(dir, 'avatar.jpg')
  await writeFile(path, JPEG_1080)
  const fetchImpl = igFetchFake({
    rupload: { upload_id: '9', status: 'ok' },
    profilePic: profilePicPayload(),
  })
  const result = await igProfilePic({ path }, await deps(fetchImpl))
  assert.equal(result.uploadId, '9')
  assert.equal(result.username, 'purplestockapp')
  assert.equal(result.mime, 'image/jpeg')
})
