import assert from 'node:assert/strict'
import test from 'node:test'

import { configureBody, configureClipsBody, requireUploadId } from '../src/configure-body.js'

const session = { jazoest: '21234', dtsg: 'AQzTok', lsd: 'LsdTok' }

test('requireUploadId trims and rejects a blank id', () => {
  assert.equal(requireUploadId(' 1796 '), '1796')
  assert.throws(
    () => requireUploadId('  '),
    (error) => error.message === 'uploadId é obrigatório',
  )
})

test('configureBody sets library creation_flow fields', () => {
  const params = new URLSearchParams(
    configureBody({
      uploadId: '1796778338666',
      caption: 'Sistema de estoque com QR code.',
      disableComments: true,
      session,
    }),
  )
  assert.equal(params.get('upload_id'), '1796778338666')
  assert.equal(params.get('caption'), 'Sistema de estoque com QR code.')
  assert.equal(params.get('source_type'), 'library')
  assert.equal(params.get('media_share_flow'), 'creation_flow')
  assert.equal(params.get('disable_comments'), '1')
  assert.equal(params.get('jazoest'), '21234')
  assert.equal(params.get('fb_dtsg'), 'AQzTok')
})

test('configureClipsBody prefixes signed_body with SIGNATURE.', () => {
  const params = new URLSearchParams(
    configureClipsBody({
      uploadId: '1796907211017',
      caption: 'Hora Solar',
      disableComments: false,
      session,
    }),
  )
  assert.equal(params.get('lsd'), 'LsdTok')
  assert.match(params.get('signed_body'), /^SIGNATURE\./)
  const signed = JSON.parse(params.get('signed_body').slice('SIGNATURE.'.length))
  assert.equal(signed.upload_id, '1796907211017')
  assert.equal(signed.caption, 'Hora Solar')
  assert.equal(signed.source_type, 'library')
})
