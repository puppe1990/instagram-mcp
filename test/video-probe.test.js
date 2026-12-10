import assert from 'node:assert/strict'
import test from 'node:test'

import { assertMp4, probeMp4 } from '../src/video-probe.js'
import { MP4_1920, PNG_1X1, fakeMp4 } from './factories.js'

test('assertMp4 accepts ftyp and rejects jpeg', () => {
  assert.doesNotThrow(() => assertMp4(MP4_1920))
  assert.throws(
    () => assertMp4(PNG_1X1),
    (error) => error.message === 'formato de vídeo inválido: (esperado mp4)',
  )
})

test('probeMp4 reads tkhd size and mdhd duration', () => {
  assert.deepEqual(probeMp4(MP4_1920), {
    width: 1920,
    height: 1080,
    durationMs: 35749,
    mime: 'video/mp4',
  })
  assert.deepEqual(probeMp4(fakeMp4({ width: 1080, height: 1920, durationMs: 6000 })), {
    width: 1080,
    height: 1920,
    durationMs: 6000,
    mime: 'video/mp4',
  })
})

test('probeMp4 throws when moov has no video track size', () => {
  const empty = Buffer.concat([
    Buffer.from('000000146674797069736f6d000000006d703431', 'hex'),
    Buffer.from('000000086d6f6f76', 'hex'),
  ])
  assert.throws(
    () => probeMp4(empty),
    (error) => error.message === 'vídeo sem largura/altura (esperado mp4 com pista de vídeo)',
  )
})
