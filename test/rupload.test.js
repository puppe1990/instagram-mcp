import assert from 'node:assert/strict'
import test from 'node:test'

import { loadIgPage } from '../src/client.js'
import { igRupload } from '../src/rupload.js'
import { MP4_1920, PNG_1X1, homeHtml, igFetchFake, threadOpts, writeIgConfig } from './factories.js'

async function authed(fetchImpl) {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=pagecsrf; sessionid=s' })
  return threadOpts(fetchImpl, configPath)
}

test('igRupload posts bytes to i.instagram.com with entity headers', async () => {
  const fetchImpl = igFetchFake({ html: homeHtml() })
  const opts = await authed(fetchImpl)
  const session = await loadIgPage('https://www.instagram.com/', opts)
  const payload = await igRupload({
    uploadId: '1796778338666',
    bytes: PNG_1X1,
    mime: 'image/png',
    params: { share_type: 'feed', upload_id: '1796778338666' },
    session,
    opts,
  })
  assert.equal(payload.upload_id, '1796778338666')
  const call = fetchImpl.calls.find((item) => item.parsed.hostname === 'i.instagram.com')
  assert.equal(call.parsed.pathname, '/rupload_igphoto/fb_uploader_1796778338666')
  assert.equal(call.headers['x-entity-name'], 'fb_uploader_1796778338666')
  assert.equal(call.headers['content-type'], 'image/png')
  assert.equal(JSON.parse(call.headers['x-instagram-rupload-params']).share_type, 'feed')
})

test('igRupload GETs offset then POSTs raw mp4 to rupload_igvideo', async () => {
  const fetchImpl = igFetchFake({ html: homeHtml() })
  const opts = await authed(fetchImpl)
  const session = await loadIgPage('https://www.instagram.com/', opts)
  const payload = await igRupload({
    uploadId: '1796907211017',
    bytes: MP4_1920,
    kind: 'video',
    params: { is_clips_video: '1', media_type: 2, upload_id: '1796907211017' },
    session,
    opts,
  })
  assert.equal(payload.status, 'ok')
  assert.equal(payload.media_id, '1630118381766889')
  const calls = fetchImpl.calls.filter((item) =>
    item.parsed.pathname.startsWith('/rupload_igvideo/'),
  )
  assert.equal(calls.length, 2)
  assert.equal(calls[0].method, 'GET')
  assert.equal(calls[1].method, 'POST')
  assert.equal(calls[0].parsed.pathname, '/rupload_igvideo/fb_uploader_1796907211017')
  assert.equal(calls[1].headers['x-entity-length'], String(MP4_1920.byteLength))
  assert.equal(calls[1].headers['x-entity-name'], 'fb_uploader_1796907211017')
  assert.equal(calls[1].headers['content-type'], undefined)
  assert.equal(calls[1].headers['x-entity-type'], undefined)
  assert.equal(JSON.parse(calls[1].headers['x-instagram-rupload-params']).is_clips_video, '1')
})
