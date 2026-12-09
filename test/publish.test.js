import assert from 'node:assert/strict'
import test from 'node:test'

import { publishFeed } from '../src/publish.js'
import {
  configurePayload,
  igFetchFake,
  jsonResponse,
  threadOpts,
  writeIgConfig,
} from './factories.js'

async function authed(fetchImpl) {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=testcsrf; sessionid=s' })
  return threadOpts(fetchImpl, configPath)
}

test('publishFeed posts configure with library creation_flow and returns the shortcode', async () => {
  const fetchImpl = igFetchFake({
    configure: configurePayload({ caption: 'Sistema de estoque com QR code.' }),
  })
  const result = await publishFeed({
    uploadId: '1796778338666',
    caption: 'Sistema de estoque com QR code.',
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.shortcode, 'DgtW8njyCTu')
  assert.equal(result.mediaId, '4047992562744042734')
  assert.equal(result.url, 'https://www.instagram.com/p/DgtW8njyCTu/')
  assert.equal(result.caption, 'Sistema de estoque com QR code.')
  assert.equal(result.productType, 'feed')
  const call = fetchImpl.calls.find((item) => item.parsed.pathname === '/api/v1/media/configure/')
  assert.equal(call.params.get('upload_id'), '1796778338666')
  assert.equal(call.params.get('caption'), 'Sistema de estoque com QR code.')
  assert.equal(call.params.get('source_type'), 'library')
  assert.equal(call.params.get('media_share_flow'), 'creation_flow')
  assert.equal(call.params.get('disable_comments'), '0')
  assert.equal(call.params.get('archive_only'), 'false')
  assert.ok(call.params.get('fb_dtsg'))
  assert.ok(call.headers['x-ig-www-claim'])
  assert.equal(JSON.stringify(result).includes('hmac.'), false)
})

test('publishFeed sets disable_comments when asked', async () => {
  const fetchImpl = igFetchFake({ configure: configurePayload() })
  await publishFeed({
    uploadId: '1',
    disableComments: true,
    ...(await authed(fetchImpl)),
  })
  const call = fetchImpl.calls.find((item) => item.parsed.pathname === '/api/v1/media/configure/')
  assert.equal(call.params.get('disable_comments'), '1')
})

test('publishFeed requires uploadId', async () => {
  await assert.rejects(
    () => publishFeed({ uploadId: '  ', env: {} }),
    (error) => error.message === 'uploadId é obrigatório',
  )
})

test('publishFeed throws the configure fail message', async () => {
  const fetchImpl = igFetchFake({
    configure: jsonResponse({ status: 'fail', message: 'media_needs_reupload' }),
  })
  await assert.rejects(
    async () => publishFeed({ uploadId: '1', ...(await authed(fetchImpl)) }),
    (error) => error.message === 'não foi possível publicar: media_needs_reupload',
  )
})
