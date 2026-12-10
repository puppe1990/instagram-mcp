import assert from 'node:assert/strict'
import test from 'node:test'

import { IgHttpError, igGraphql, igRupload, loadIgPage, wrapNetwork } from '../src/client.js'
import { SESSION_EXPIRED_MESSAGE } from '../src/constants.js'
import {
  MP4_1920,
  PNG_1X1,
  homeHtml,
  htmlResponse,
  igFetchFake,
  jsonResponse,
  threadOpts,
  writeIgConfig,
} from './factories.js'

async function authed(fetchImpl) {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=pagecsrf; sessionid=s' })
  return threadOpts(fetchImpl, configPath)
}

test('loadIgPage returns tokens html and claim from the page', async () => {
  const fetchImpl = igFetchFake({
    html: homeHtml({ csrf: 'pagecsrf', dtsg: 'AQzTok', claim: 'hmac.TESTCLAIM' }),
  })
  const session = await loadIgPage('https://www.instagram.com/', await authed(fetchImpl))
  assert.equal(session.csrf, 'pagecsrf')
  assert.equal(session.dtsg, 'AQzTok')
  assert.equal(session.wwwClaim, 'hmac.TESTCLAIM')
  assert.match(session.html, /csrf_token/)
})

test('loadIgPage prefers x-ig-set-www-claim over the HTML claim', async () => {
  const fetchImpl = igFetchFake({
    html: homeHtml({ claim: 'hmac.HTML' }),
    htmlHeaders: { 'x-ig-set-www-claim': 'hmac.HEADER' },
  })
  const session = await loadIgPage('https://www.instagram.com/', await authed(fetchImpl))
  assert.equal(session.wwwClaim, 'hmac.HEADER')
})

test('loadIgPage maps login HTML to the session expired message', async () => {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=x; sessionid=s' })
  const fetchImpl = async () =>
    htmlResponse('<html></html>', {
      url: 'https://www.instagram.com/accounts/login/',
    })
  await assert.rejects(
    () =>
      loadIgPage('https://www.instagram.com/', {
        fetchImpl,
        configPath,
        env: {},
      }),
    (error) => error.message === SESSION_EXPIRED_MESSAGE,
  )
})

test('igGraphql strips the for (;;); prefix and returns data', async () => {
  const fetchImpl = igFetchFake({
    html: homeHtml(),
    posts: `for (;;);${JSON.stringify({ data: { ok: true } })}`,
  })
  const opts = await authed(fetchImpl)
  const session = await loadIgPage('https://www.instagram.com/', opts)
  const json = await igGraphql('posts', { username: 'purplestockapp' }, session, opts)
  assert.equal(json.data.ok, true)
  const call = fetchImpl.calls.find((item) => item.friendly === 'PolarisProfilePostsQuery')
  assert.equal(call.params.get('doc_id'), '28799618243050172')
})

test('igGraphql throws HTTP status path on a failed GraphQL POST', async () => {
  const fetchImpl = igFetchFake({
    html: homeHtml(),
    posts: jsonResponse({ data: {} }, 500),
  })
  const opts = await authed(fetchImpl)
  const session = await loadIgPage('https://www.instagram.com/', opts)
  await assert.rejects(
    () => igGraphql('posts', { username: 'x' }, session, opts),
    (error) => error instanceof IgHttpError && error.message === 'HTTP 500 /api/graphql',
  )
})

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

test('wrapNetwork maps fetch TypeError to Instagram indisponível', () => {
  assert.throws(
    () => wrapNetwork(new TypeError('fetch failed'), 'https://www.instagram.com/'),
    (error) => error.message === 'Instagram indisponível em https://www.instagram.com/',
  )
})
