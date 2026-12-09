import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { uploadFeedImage } from '../src/image.js'
import {
  JPEG_1080,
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

test('uploadFeedImage ruploads PNG bytes with feed share_type and injectable nowMs', async () => {
  const fetchImpl = igFetchFake({
    rupload: { upload_id: '1796778338666', status: 'ok' },
  })
  const result = await uploadFeedImage({
    bytes: PNG_1X1,
    nowMs: 1796778338666,
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.uploadId, '1796778338666')
  assert.equal(result.width, 1)
  assert.equal(result.height, 1)
  assert.equal(result.mime, 'image/png')
  const call = fetchImpl.calls.find((item) => item.parsed.hostname === 'i.instagram.com')
  assert.equal(call.parsed.pathname, '/rupload_igphoto/fb_uploader_1796778338666')
  const params = JSON.parse(call.headers['x-instagram-rupload-params'])
  assert.equal(params.share_type, 'feed')
  assert.equal(params.media_type, 1)
  assert.equal(params.upload_media_width, 1)
  assert.equal(params.upload_media_height, 1)
  assert.equal(params.provenance_metadata, '{"origin":["EXTERNAL"]}')
})

test('uploadFeedImage reads a local jpeg path', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ig-mcp-img-'))
  const filePath = join(dir, 'post.jpg')
  await writeFile(filePath, JPEG_1080)
  const fetchImpl = igFetchFake({
    rupload: { upload_id: '42', status: 'ok' },
  })
  const result = await uploadFeedImage({
    filePath,
    nowMs: 42,
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.uploadId, '42')
  assert.equal(result.width, 1080)
  assert.equal(result.mime, 'image/jpeg')
})

test('uploadFeedImage throws when the path is missing', async () => {
  await assert.rejects(
    () => uploadFeedImage({ filePath: '', env: {} }),
    (error) => error.message === 'caminho da imagem é obrigatório',
  )
})

test('uploadFeedImage throws when the file is absent', async () => {
  await assert.rejects(
    () => uploadFeedImage({ filePath: '/tmp/ig-mcp-missing-nope.png', env: {} }),
    (error) => error.message === 'imagem não encontrada: /tmp/ig-mcp-missing-nope.png',
  )
})

test('uploadFeedImage throws when the rupload has no upload_id', async () => {
  const fetchImpl = igFetchFake({ rupload: jsonResponse({ status: 'ok' }) })
  await assert.rejects(
    async () =>
      uploadFeedImage({
        bytes: PNG_1X1,
        nowMs: 1,
        ...(await authed(fetchImpl)),
      }),
    (error) => error.message === 'upload sem upload_id na resposta',
  )
})
