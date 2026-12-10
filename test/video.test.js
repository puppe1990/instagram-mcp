import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { uploadClipsVideo } from '../src/video.js'
import {
  JPEG_1080,
  JPEG_1080x1920,
  MP4_1920,
  PNG_1X1,
  igFetchFake,
  jsonResponse,
  threadOpts,
  writeIgConfig,
} from './factories.js'

async function authed(fetchImpl) {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=testcsrf; sessionid=s' })
  return threadOpts(fetchImpl, configPath)
}

test('uploadClipsVideo ruploads mp4 then jpeg cover with the same upload_id', async () => {
  const fetchImpl = igFetchFake({
    rupload: { upload_id: '1796907211017', status: 'ok' },
    ruploadVideo: { media_id: '1630118381766889', status: 'ok' },
  })
  const result = await uploadClipsVideo({
    bytes: MP4_1920,
    coverBytes: JPEG_1080,
    nowMs: 1796907211017,
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.uploadId, '1796907211017')
  assert.equal(result.width, 1920)
  assert.equal(result.height, 1080)
  assert.equal(result.durationMs, 35749)
  assert.equal(result.mime, 'video/mp4')
  const videoPost = fetchImpl.calls.find(
    (item) => item.method === 'POST' && item.parsed.pathname.startsWith('/rupload_igvideo/'),
  )
  const cover = fetchImpl.calls.find((item) => item.parsed.pathname.startsWith('/rupload_igphoto/'))
  assert.equal(videoPost.parsed.pathname, '/rupload_igvideo/fb_uploader_1796907211017')
  assert.equal(cover.parsed.pathname, '/rupload_igphoto/fb_uploader_1796907211017')
  const videoParams = JSON.parse(videoPost.headers['x-instagram-rupload-params'])
  assert.equal(videoParams.is_clips_video, '1')
  assert.equal(videoParams.is_sidecar, '0')
  assert.equal(videoParams.media_type, 2)
  assert.equal(videoParams.upload_media_duration_ms, 35749)
  assert.equal(videoParams.upload_media_width, 1920)
  assert.equal(videoParams.upload_media_height, 1080)
  assert.equal(videoParams['client-passthrough'], '1')
  assert.equal(cover.headers['content-type'], 'image/jpeg')
  const coverParams = JSON.parse(cover.headers['x-instagram-rupload-params'])
  assert.equal(coverParams.media_type, 2)
  assert.equal(coverParams.upload_id, '1796907211017')
  const order = fetchImpl.calls
    .filter((item) => item.parsed.hostname === 'i.instagram.com')
    .map((item) => `${item.method} ${item.parsed.pathname}`)
  assert.deepEqual(order, [
    'GET /rupload_igvideo/fb_uploader_1796907211017',
    'POST /rupload_igvideo/fb_uploader_1796907211017',
    'POST /rupload_igphoto/fb_uploader_1796907211017',
  ])
})

test('uploadClipsVideo reads local mp4 and cover jpeg paths', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ig-mcp-vid-'))
  const filePath = join(dir, 'reel.mp4')
  const coverPath = join(dir, 'cover.jpg')
  await writeFile(filePath, MP4_1920)
  await writeFile(coverPath, JPEG_1080)
  const fetchImpl = igFetchFake({
    rupload: { upload_id: '42', status: 'ok' },
  })
  const result = await uploadClipsVideo({
    filePath,
    coverPath,
    nowMs: 42,
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.uploadId, '42')
  assert.equal(result.durationMs, 35749)
})

test('uploadClipsVideo extracts a jpeg cover with ffmpeg when cover is omitted', async () => {
  const fetchImpl = igFetchFake({
    rupload: { upload_id: '7', status: 'ok' },
  })
  let ffmpegArgs = null
  const result = await uploadClipsVideo({
    bytes: MP4_1920,
    filePath: '/tmp/reel.mp4',
    nowMs: 7,
    execFileImpl: async (bin, args) => {
      ffmpegArgs = { bin, args }
      await writeFile(args.at(-1), JPEG_1080)
    },
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.uploadId, '7')
  assert.equal(ffmpegArgs.bin, 'ffmpeg')
  assert.equal(ffmpegArgs.args.includes('-frames:v'), true)
  const cover = fetchImpl.calls.find((item) => item.parsed.pathname.startsWith('/rupload_igphoto/'))
  assert.ok(cover)
})

test('uploadClipsVideo ffmpeg cover forces yuvj420p 1080x1920', async () => {
  const fetchImpl = igFetchFake({
    rupload: { upload_id: '7', status: 'ok' },
  })
  let ffmpegArgs = null
  await uploadClipsVideo({
    bytes: MP4_1920,
    filePath: '/tmp/reel.mp4',
    nowMs: 7,
    execFileImpl: async (_bin, args) => {
      ffmpegArgs = args
      await writeFile(args.at(-1), JPEG_1080x1920)
    },
    ...(await authed(fetchImpl)),
  })
  assert.equal(ffmpegArgs.includes('yuvj420p'), true)
  assert.equal(
    ffmpegArgs.some((arg) => String(arg).includes('1080:1920')),
    true,
  )
  const cover = fetchImpl.calls.find((item) => item.parsed.pathname.startsWith('/rupload_igphoto/'))
  const coverParams = JSON.parse(cover.headers['x-instagram-rupload-params'])
  assert.equal(coverParams.upload_media_width, 1080)
  assert.equal(coverParams.upload_media_height, 1920)
})

test('uploadClipsVideo throws when the path is missing', async () => {
  await assert.rejects(
    () => uploadClipsVideo({ filePath: '', env: {} }),
    (error) => error.message === 'caminho do vídeo é obrigatório',
  )
})

test('uploadClipsVideo throws when the file is absent', async () => {
  await assert.rejects(
    () => uploadClipsVideo({ filePath: '/tmp/ig-mcp-missing-nope.mp4', env: {} }),
    (error) => error.message === 'vídeo não encontrado: /tmp/ig-mcp-missing-nope.mp4',
  )
})

test('uploadClipsVideo throws on non-mp4 bytes', async () => {
  await assert.rejects(
    () => uploadClipsVideo({ bytes: PNG_1X1, coverBytes: JPEG_1080, env: {} }),
    (error) => error.message === 'formato de vídeo inválido: (esperado mp4)',
  )
})

test('uploadClipsVideo throws when cover and ffmpeg are missing', async () => {
  await assert.rejects(
    () =>
      uploadClipsVideo({
        bytes: MP4_1920,
        execFileImpl: async () => {
          throw new Error('ENOENT')
        },
        env: {},
      }),
    (error) => error.message === 'capa do reel é obrigatória (jpeg) ou instale ffmpeg',
  )
})

test('uploadClipsVideo throws when the cover rupload has no upload_id', async () => {
  const fetchImpl = igFetchFake({
    rupload: jsonResponse({ status: 'ok' }),
    ruploadVideo: { media_id: '1', status: 'ok' },
  })
  await assert.rejects(
    async () =>
      uploadClipsVideo({
        bytes: MP4_1920,
        coverBytes: JPEG_1080,
        nowMs: 1,
        ...(await authed(fetchImpl)),
      }),
    (error) => error.message === 'upload sem upload_id na resposta',
  )
})
