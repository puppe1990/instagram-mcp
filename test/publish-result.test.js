import assert from 'node:assert/strict'
import test from 'node:test'

import {
  pendingClips,
  publishedClipsFromGrid,
  publishedFromConfigure,
} from '../src/publish-result.js'

test('publishedFromConfigure maps media.code and throws on status fail', () => {
  const published = publishedFromConfigure(
    { status: 'ok', media: { code: 'DgtW8njyCTu', pk: '1', product_type: 'feed' } },
    'oi',
  )
  assert.equal(published.shortcode, 'DgtW8njyCTu')
  assert.equal(published.caption, 'oi')
  assert.throws(
    () => publishedFromConfigure({ status: 'fail', message: 'media_needs_reupload' }, 'oi'),
    (error) => error.message === 'não foi possível publicar: media_needs_reupload',
  )
})

test('publishedClipsFromGrid keeps productType clips', () => {
  const published = publishedClipsFromGrid(
    { shortcode: 'DgxZMXbvl5e', mediaId: '9' },
    'Estoque com QR no celular.',
  )
  assert.equal(published.url, 'https://www.instagram.com/reels/DgxZMXbvl5e/')
  assert.equal(published.productType, 'clips')
})

test('pendingClips tells the agent not to republish the uploadId', () => {
  const pending = pendingClips({ uploadId: '1796913347381', caption: 'reel' })
  assert.equal(pending.pending, true)
  assert.equal(pending.uploadId, '1796913347381')
  assert.match(pending.message, /não republicar o mesmo uploadId/)
})
