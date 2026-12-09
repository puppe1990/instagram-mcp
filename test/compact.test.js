import assert from 'node:assert/strict'
import test from 'node:test'

import { compactMe, compactPublished, compactUpload } from '../src/compact.js'
import { formDataPayload } from './factories.js'

test('compactMe keeps public fields and drops email and phone', () => {
  const me = compactMe(formDataPayload())
  assert.deepEqual(me, {
    username: 'purplestockapp',
    fullName: 'Purple Stock',
    biography: 'Sistema de estoque com QR code.',
    externalUrl: '',
    chainingEnabled: true,
  })
  const dumped = JSON.stringify(me)
  assert.equal(dumped.includes('secret@example.com'), false)
  assert.equal(dumped.includes('+5511995597242'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(me, 'email'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(me, 'phone_number'), false)
})

test('compactMe throws when username is missing', () => {
  assert.throws(
    () => compactMe({ form_data: { first_name: 'x' } }),
    (error) => error.message === 'conta sem username na resposta',
  )
})

test('compactUpload requires upload_id', () => {
  assert.deepEqual(
    compactUpload({
      uploadId: '1796778338666',
      status: 'ok',
      width: 1,
      height: 1,
      mime: 'image/png',
    }),
    {
      uploadId: '1796778338666',
      status: 'ok',
      width: 1,
      height: 1,
      mime: 'image/png',
    },
  )
  assert.throws(
    () => compactUpload({ uploadId: '', status: 'ok' }),
    (error) => error.message === 'upload sem upload_id na resposta',
  )
})

test('compactPublished builds /p/ or /reels/ from productType', () => {
  assert.equal(
    compactPublished({ shortcode: 'DgtW8njyCTu', mediaId: '1', caption: 'oi' }).url,
    'https://www.instagram.com/p/DgtW8njyCTu/',
  )
  assert.equal(
    compactPublished({ shortcode: 'DgtW8njyCTu', mediaId: '1', productType: 'clips' }).url,
    'https://www.instagram.com/reels/DgtW8njyCTu/',
  )
  assert.throws(
    () => compactPublished({ shortcode: '', mediaId: '1' }),
    (error) => error.message === 'post sem código na resposta',
  )
})
