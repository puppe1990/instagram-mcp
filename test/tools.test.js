import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { igImage, igMe, igMedia, igPosts, igProfileEdit, igPublish } from '../src/tools.js'
import {
  PNG_1X1,
  configurePayload,
  feedNode,
  feedPayload,
  formDataPayload,
  igFetchFake,
  mediaHtml,
  threadOpts,
  writeIgConfig,
} from './factories.js'

async function deps(fetchImpl) {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=testcsrf; sessionid=s' })
  return threadOpts(fetchImpl, configPath)
}

test('igMe returns the compact signed-in account', async () => {
  const fetchImpl = igFetchFake({ me: formDataPayload() })
  const result = await igMe({}, await deps(fetchImpl))
  assert.equal(result.username, 'purplestockapp')
})

test('igPosts lists the profile grid', async () => {
  const fetchImpl = igFetchFake({
    posts: feedPayload([feedNode({ code: 'DgtW8njyCTu', product_type: 'feed' })]),
  })
  const result = await igPosts({ url: '@purplestockapp' }, await deps(fetchImpl))
  assert.equal(result.posts[0].shortcode, 'DgtW8njyCTu')
})

test('igMedia returns one post ficha', async () => {
  const fetchImpl = igFetchFake({ html: mediaHtml() })
  const result = await igMedia({ url: 'DgtW8njyCTu' }, await deps(fetchImpl))
  assert.equal(result.shortcode, 'DgtW8njyCTu')
  assert.equal(result.mediaId, '4047992562744042734')
})

test('igImage ruploads from a local path via tools', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ig-mcp-tool-'))
  const path = join(dir, 'post.png')
  await writeFile(path, PNG_1X1)
  const fetchImpl = igFetchFake({ rupload: { upload_id: '9', status: 'ok' } })
  const result = await igImage({ path }, await deps(fetchImpl))
  assert.equal(result.uploadId, '9')
  assert.equal(result.mime, 'image/png')
})

test('igPublish publishes with uploadId and caption', async () => {
  const fetchImpl = igFetchFake({ configure: configurePayload({ caption: 'oi' }) })
  const result = await igPublish(
    { uploadId: '1796778338666', caption: 'oi' },
    await deps(fetchImpl),
  )
  assert.equal(result.shortcode, 'DgtW8njyCTu')
})

test('igProfileEdit patches biography', async () => {
  const fetchImpl = igFetchFake({ me: formDataPayload(), edit: { status: 'ok' } })
  const result = await igProfileEdit({ biography: 'nova bio' }, await deps(fetchImpl))
  assert.equal(result.biography, 'nova bio')
})
