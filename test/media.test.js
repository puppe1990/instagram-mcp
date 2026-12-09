import assert from 'node:assert/strict'
import test from 'node:test'

import { fetchMedia } from '../src/media.js'
import { igFetchFake, mediaHtml, threadOpts, writeIgConfig } from './factories.js'

async function authed(fetchImpl) {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=testcsrf; sessionid=s' })
  return threadOpts(fetchImpl, configPath)
}

test('fetchMedia reads caption pk and image from the post HTML', async () => {
  const fetchImpl = igFetchFake({
    html: mediaHtml({
      shortcode: 'DgtW8njyCTu',
      pk: '4047992562744042734',
      caption: 'Sistema de estoque com QR code.',
    }),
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
})

test('fetchMedia marks a reel URL as clips', async () => {
  const fetchImpl = igFetchFake({
    html: mediaHtml({ shortcode: 'DgtW8njyCTu' }),
  })
  const result = await fetchMedia(
    'https://www.instagram.com/reels/DgtW8njyCTu/',
    await authed(fetchImpl),
  )
  assert.equal(result.productType, 'clips')
})

test('fetchMedia throws on junk input', async () => {
  await assert.rejects(
    () => fetchMedia('https://youtube.com/watch?v=x', { env: {} }),
    (error) => /shortcode inválido/.test(error.message),
  )
})
