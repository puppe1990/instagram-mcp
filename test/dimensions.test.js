import assert from 'node:assert/strict'
import test from 'node:test'

import { imageDimensions } from '../src/dimensions.js'
import { JPEG_1080, PNG_1X1 } from './factories.js'

test('imageDimensions reads PNG IHDR and JPEG SOF0', () => {
  assert.deepEqual(imageDimensions(PNG_1X1), { width: 1, height: 1, mime: 'image/png' })
  assert.deepEqual(imageDimensions(JPEG_1080), {
    width: 1080,
    height: 1080,
    mime: 'image/jpeg',
  })
})

test('imageDimensions honors a Uint8Array view offset', () => {
  const padded = Buffer.concat([Buffer.from([0, 0]), PNG_1X1])
  const view = padded.subarray(2)
  assert.deepEqual(imageDimensions(view), { width: 1, height: 1, mime: 'image/png' })
})

test('imageDimensions throws on non jpeg/png bytes', () => {
  assert.throws(
    () => imageDimensions(Buffer.from('GIF89a')),
    (error) => error.message === 'formato de imagem inválido: (esperado jpeg ou png)',
  )
})
