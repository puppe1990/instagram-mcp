import assert from 'node:assert/strict'
import test from 'node:test'

import { fetchMedia } from '../src/media.js'
import {
  igFetchFake,
  jsonResponse,
  mediaHtml,
  mediaInfoPayload,
  mediaNode,
  threadOpts,
  writeIgConfig,
} from './factories.js'

async function authed(fetchImpl) {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=testcsrf; sessionid=s' })
  return threadOpts(fetchImpl, configPath)
}

test('fetchMedia reads stats from /api/v1/media/{id}/info/', async () => {
  const fetchImpl = igFetchFake({
    mediaInfo: mediaInfoPayload(
      mediaNode({
        code: 'DgxZMXbvl5e',
        pk: '4049128340940807774',
        media_type: 2,
        product_type: 'clips',
        taken_at: 1796913759,
        like_count: 5,
        comment_count: 1,
        play_count: 17,
        ig_play_count: 17,
        caption: 'Estoque com QR no celular.',
      }),
    ),
  })
  const result = await fetchMedia(
    'https://www.instagram.com/reel/DgxZMXbvl5e/',
    await authed(fetchImpl),
  )
  assert.deepEqual(result, {
    shortcode: 'DgxZMXbvl5e',
    mediaId: '4049128340940807774',
    url: 'https://www.instagram.com/reels/DgxZMXbvl5e/',
    productType: 'clips',
    takenAt: 1796913759,
    caption: 'Estoque com QR no celular.',
    image: 'https://instagram.test/media.jpg',
    video: '',
    mediaType: 'video',
    carouselCount: null,
    likeCount: 5,
    commentCount: 1,
    viewCount: 17,
    owner: 'purplestockapp',
  })
  const info = fetchImpl.calls.find((call) => String(call.parsed.pathname).endsWith('/info/'))
  assert.equal(info.method, 'GET')
  assert.equal(info.parsed.pathname, '/api/v1/media/4049128340940807774/info/')
  assert.equal(
    fetchImpl.calls.some((call) => call.friendly === 'PolarisProfilePostsQuery'),
    false,
  )
})

test('fetchMedia marks a carousel with its slide count', async () => {
  const fetchImpl = igFetchFake({
    mediaInfo: mediaInfoPayload(
      mediaNode({
        code: 'Dg7dFpYFsu-',
        pk: '4051960221123660734',
        media_type: 8,
        product_type: 'carousel_container',
        carousel_media_count: 6,
        like_count: 2,
        comment_count: 0,
      }),
    ),
  })
  const result = await fetchMedia('Dg7dFpYFsu-', await authed(fetchImpl))
  assert.equal(result.productType, 'carousel_container')
  assert.equal(result.url, 'https://www.instagram.com/p/Dg7dFpYFsu-/')
  assert.equal(result.mediaType, 'carousel')
  assert.equal(result.carouselCount, 6)
  assert.equal(result.viewCount, null)
})

test('fetchMedia falls back to the post HTML when media info fails', async () => {
  const fetchImpl = igFetchFake({
    html: mediaHtml({
      shortcode: 'DgtW8njyCTu',
      pk: '4047992562744042734',
      caption: 'Sistema de estoque com QR code.',
    }),
    mediaInfo: jsonResponse({ status: 'fail', message: 'media not found' }, 400),
  })
  const result = await fetchMedia(
    'https://www.instagram.com/p/DgtW8njyCTu/',
    await authed(fetchImpl),
  )
  assert.equal(result.shortcode, 'DgtW8njyCTu')
  assert.equal(result.mediaId, '4047992562744042734')
  assert.equal(result.caption, 'Sistema de estoque com QR code.')
  assert.equal(result.image, 'https://instagram.test/p.jpg')
  assert.equal(result.productType, 'feed')
  assert.equal(result.url, 'https://www.instagram.com/p/DgtW8njyCTu/')
  assert.equal(result.likeCount, null)
  assert.equal(result.viewCount, null)
})

test('fetchMedia marks a reel URL as clips on the HTML fallback', async () => {
  const fetchImpl = igFetchFake({
    html: mediaHtml({ shortcode: 'DgtW8njyCTu' }),
    mediaInfo: jsonResponse({ status: 'fail' }, 404),
  })
  const result = await fetchMedia(
    'https://www.instagram.com/reels/DgtW8njyCTu/',
    await authed(fetchImpl),
  )
  assert.equal(result.productType, 'clips')
  assert.equal(result.url, 'https://www.instagram.com/reels/DgtW8njyCTu/')
})

test('fetchMedia throws on junk input', async () => {
  await assert.rejects(
    () => fetchMedia('https://youtube.com/watch?v=x', { env: {} }),
    (error) => /shortcode inválido/.test(error.message),
  )
})
