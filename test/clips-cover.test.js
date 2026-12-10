import assert from 'node:assert/strict'
import test from 'node:test'

import { COVER_HEIGHT, COVER_WIDTH, resolveCoverBytes } from '../src/clips-cover.js'
import { JPEG_1080 } from './factories.js'

test('cover constants are Polariz 1080×1920', () => {
  assert.equal(COVER_WIDTH, 1080)
  assert.equal(COVER_HEIGHT, 1920)
})

test('resolveCoverBytes returns given coverBytes without ffmpeg', async () => {
  const bytes = await resolveCoverBytes({ coverBytes: JPEG_1080 })
  assert.equal(bytes, JPEG_1080)
})

test('resolveCoverBytes throws when cover and filePath are missing', async () => {
  await assert.rejects(
    () => resolveCoverBytes({}),
    (error) => error.message === 'capa do reel é obrigatória (jpeg) ou instale ffmpeg',
  )
})
