import assert from 'node:assert/strict'
import test from 'node:test'

import { publishClips, publishFeed } from '../src/publish.js'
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

const noPosts = async () => ({ posts: [] })

function clipsPost(overrides = {}) {
  return {
    shortcode: overrides.shortcode ?? 'DgxZMXbvl5e',
    mediaId: overrides.mediaId ?? '4049110000000000000',
    url: overrides.url ?? 'https://www.instagram.com/reels/DgxZMXbvl5e/',
    caption: overrides.caption ?? 'Estoque com QR no celular.',
    productType: 'clips',
  }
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

test('publishClips polls configure_to_clips until media.code', async () => {
  let n = 0
  const fetchImpl = igFetchFake({
    configureClips: () => {
      n += 1
      if (n < 3) return { status: 'fail', message: 'Transcode not finished yet.' }
      return configurePayload({
        product_type: 'clips',
        code: 'DgxMwNboRpj',
        pk: '4049073629497989731',
        caption: 'Hora Solar',
      })
    },
  })
  const sleeps = []
  const result = await publishClips({
    uploadId: '1796907211017',
    caption: 'Hora Solar',
    lookupPosts: noPosts,
    sleepImpl: async (ms) => {
      sleeps.push(ms)
    },
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.shortcode, 'DgxMwNboRpj')
  assert.equal(result.mediaId, '4049073629497989731')
  assert.equal(result.url, 'https://www.instagram.com/reels/DgxMwNboRpj/')
  assert.equal(result.productType, 'clips')
  assert.equal(result.caption, 'Hora Solar')
  const clipsCalls = fetchImpl.calls.filter(
    (item) => item.parsed.pathname === '/api/v1/media/configure_to_clips/',
  )
  assert.equal(clipsCalls.length, 3)
  assert.equal(sleeps.length, 2)
  assert.equal(clipsCalls[0].params.get('upload_id'), '1796907211017')
  assert.equal(clipsCalls[0].params.get('caption'), 'Hora Solar')
  assert.equal(clipsCalls[0].params.get('clips_share_preview_to_feed'), '1')
  assert.equal(clipsCalls[0].params.get('source_type'), 'library')
  assert.equal(clipsCalls[0].params.get('media_share_flow'), 'creation_flow')
  assert.equal(clipsCalls[0].params.get('video_subtitles_enabled'), '0')
  assert.match(clipsCalls[0].params.get('signed_body'), /^SIGNATURE\./)
  const signed = JSON.parse(clipsCalls[0].params.get('signed_body').slice('SIGNATURE.'.length))
  assert.equal(signed.upload_id, '1796907211017')
  assert.equal(JSON.stringify(result).includes('hmac.'), false)
  assert.equal(
    fetchImpl.calls.some((item) => item.parsed.pathname === '/api/v1/media/configure/'),
    false,
  )
})

test('publishClips returns pending when transcode never finishes', async () => {
  const fetchImpl = igFetchFake({
    configureClips: { status: 'fail', message: 'Transcode not finished yet.' },
  })
  const result = await publishClips({
    uploadId: '1796913347381',
    caption: 'Estoque com QR no celular.',
    pollAttempts: 2,
    lookupPosts: noPosts,
    sleepImpl: async () => {},
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.pending, true)
  assert.equal(result.uploadId, '1796913347381')
  assert.equal(result.productType, 'clips')
  assert.equal(result.shortcode, undefined)
  assert.match(result.message, /não republicar o mesmo uploadId/)
  const clipsCalls = fetchImpl.calls.filter(
    (item) => item.parsed.pathname === '/api/v1/media/configure_to_clips/',
  )
  assert.equal(clipsCalls.length, 2)
})

test('publishClips on timeout returns the matching reel from the grid', async () => {
  const fetchImpl = igFetchFake({
    configureClips: { status: 'fail', message: 'Transcode not finished yet.' },
  })
  let lookups = 0
  const result = await publishClips({
    uploadId: '1',
    caption: 'Estoque com QR no celular.',
    pollAttempts: 2,
    lookupPosts: async () => {
      lookups += 1
      if (lookups === 1) return { posts: [] }
      return { posts: [clipsPost()] }
    },
    sleepImpl: async () => {},
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.shortcode, 'DgxZMXbvl5e')
  assert.equal(result.pending, undefined)
  assert.equal(result.url, 'https://www.instagram.com/reels/DgxZMXbvl5e/')
  assert.equal(result.productType, 'clips')
  assert.equal(lookups, 2)
  const clipsCalls = fetchImpl.calls.filter(
    (item) => item.parsed.pathname === '/api/v1/media/configure_to_clips/',
  )
  assert.equal(clipsCalls.length, 2)
})

test('publishClips still configures when grid lookup fails', async () => {
  const fetchImpl = igFetchFake({
    configureClips: configurePayload({
      product_type: 'clips',
      code: 'DgxMwNboRpj',
      pk: '4049073629497989731',
    }),
  })
  const result = await publishClips({
    uploadId: '1',
    caption: 'reel',
    lookupPosts: async () => {
      throw new Error('HTTP 599 /api/graphql')
    },
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.shortcode, 'DgxMwNboRpj')
})

test('publishClips skips configure when the grid already has the caption', async () => {
  const fetchImpl = igFetchFake({
    configureClips: configurePayload({
      product_type: 'clips',
      code: 'SHOULDNOT',
    }),
  })
  const result = await publishClips({
    uploadId: '1',
    caption: 'Estoque com QR no celular.',
    lookupPosts: async () => ({ posts: [clipsPost({ shortcode: 'DgxYdWuPQjX' })] }),
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.shortcode, 'DgxYdWuPQjX')
  assert.equal(
    fetchImpl.calls.some((item) => item.parsed.pathname === '/api/v1/media/configure_to_clips/'),
    false,
  )
})

test('publishClips throws a terminal configure fail without polling', async () => {
  const fetchImpl = igFetchFake({
    configureClips: { status: 'fail', message: 'media_needs_reupload' },
  })
  await assert.rejects(
    async () =>
      publishClips({
        uploadId: '1',
        lookupPosts: noPosts,
        sleepImpl: async () => {},
        ...(await authed(fetchImpl)),
      }),
    (error) => error.message === 'não foi possível publicar: media_needs_reupload',
  )
  const clipsCalls = fetchImpl.calls.filter(
    (item) => item.parsed.pathname === '/api/v1/media/configure_to_clips/',
  )
  assert.equal(clipsCalls.length, 1)
})

test('publishClips requires uploadId', async () => {
  await assert.rejects(
    () => publishClips({ uploadId: '  ', env: {} }),
    (error) => error.message === 'uploadId é obrigatório',
  )
})

test('publishClips default poll is 24 attempts at 7s', async () => {
  const fetchImpl = igFetchFake({
    configureClips: { status: 'fail', message: 'Transcode not finished yet.' },
  })
  const sleeps = []
  const result = await publishClips({
    uploadId: '1',
    caption: 'Estoque com QR no celular.',
    lookupPosts: noPosts,
    sleepImpl: async (ms) => {
      sleeps.push(ms)
    },
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.pending, true)
  assert.equal(sleeps.length, 23)
  assert.equal(sleeps[0], 7000)
  const clipsCalls = fetchImpl.calls.filter(
    (item) => item.parsed.pathname === '/api/v1/media/configure_to_clips/',
  )
  assert.equal(clipsCalls.length, 24)
})

test('publishClips throws when configure_to_clips is ok without media.code', async () => {
  const fetchImpl = igFetchFake({
    configureClips: { status: 'ok' },
  })
  await assert.rejects(
    async () =>
      publishClips({
        uploadId: '1',
        pollAttempts: 4,
        lookupPosts: noPosts,
        sleepImpl: async () => {},
        ...(await authed(fetchImpl)),
      }),
    (error) =>
      error.message === 'não foi possível publicar: configure_to_clips sem media.code (status=ok)',
  )
  const clipsCalls = fetchImpl.calls.filter(
    (item) => item.parsed.pathname === '/api/v1/media/configure_to_clips/',
  )
  assert.equal(clipsCalls.length, 1)
})
