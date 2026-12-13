import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { DOC_IDS, FRIENDLY } from '../src/constants.js'
import { uploadProfilePic } from '../src/profile-pic.js'
import {
  JPEG_1080,
  PNG_1X1,
  homeHtml,
  igFetchFake,
  jsonResponse,
  profilePicPayload,
  threadOpts,
  writeIgConfig,
} from './factories.js'

async function authed(fetchImpl) {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=testcsrf; sessionid=s' })
  return threadOpts(fetchImpl, configPath)
}

function ruploadCall(fetchImpl) {
  return fetchImpl.calls.find((item) => item.parsed.hostname === 'i.instagram.com')
}

function mutationCall(fetchImpl) {
  return fetchImpl.calls.find(
    (item) => item.parsed.pathname === '/api/graphql' && item.friendly === FRIENDLY.profilePic,
  )
}

test('uploadProfilePic ruploads jpeg without feed share_type then mutates with upload_id', async () => {
  const fetchImpl = igFetchFake({
    rupload: { upload_id: '1797165659080', status: 'ok' },
    profilePic: profilePicPayload(),
  })
  const result = await uploadProfilePic({
    bytes: JPEG_1080,
    nowMs: 1797165659080,
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.uploadId, '1797165659080')
  assert.equal(result.username, 'purplestockapp')
  assert.equal(result.status, 'ok')
  assert.equal(result.width, 1080)
  assert.equal(result.height, 1080)
  assert.equal(result.mime, 'image/jpeg')
  const dumped = JSON.stringify(result)
  assert.equal(dumped.includes('instagram.test/pic.jpg'), false)
  const upload = ruploadCall(fetchImpl)
  assert.equal(upload.parsed.pathname, '/rupload_igphoto/fb_uploader_1797165659080')
  const params = JSON.parse(upload.headers['x-instagram-rupload-params'])
  assert.equal(Object.hasOwn(params, 'share_type'), false)
  assert.equal(params.media_type, 1)
  assert.equal(params.upload_id, '1797165659080')
  assert.equal(params.upload_media_width, 1080)
  assert.equal(params.upload_media_height, 1080)
  assert.equal(params.provenance_metadata, '{"origin":["EXTERNAL"]}')
  const mutation = mutationCall(fetchImpl)
  assert.equal(mutation.method, 'POST')
  assert.equal(mutation.friendly, 'PolarisUserActionSetProfilePicMutation')
  assert.equal(mutation.params.get('doc_id'), DOC_IDS.profilePic)
  assert.equal(mutation.params.get('doc_id'), '28293585443628449')
  assert.deepEqual(mutation.variables, { upload_id: '1797165659080' })
})

test('uploadProfilePic reads a local jpeg path', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ig-mcp-pic-'))
  const filePath = join(dir, 'avatar.jpg')
  await writeFile(filePath, JPEG_1080)
  const fetchImpl = igFetchFake({
    rupload: { upload_id: '42', status: 'ok' },
    profilePic: profilePicPayload(),
  })
  const result = await uploadProfilePic({
    filePath,
    nowMs: 42,
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.uploadId, '42')
  assert.equal(result.mime, 'image/jpeg')
})

test('uploadProfilePic usa o channel da página no compacto', async () => {
  const fetchImpl = igFetchFake({
    html: homeHtml({ username: 'selo_certo' }),
    rupload: { upload_id: '7', status: 'ok' },
    profilePic: profilePicPayload({ username: 'selo_certo' }),
  })
  const result = await uploadProfilePic({
    bytes: PNG_1X1,
    nowMs: 7,
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.username, 'selo_certo')
  assert.equal(result.width, 1)
  assert.equal(result.mime, 'image/png')
})

test('uploadProfilePic throws when the path is missing', async () => {
  await assert.rejects(
    () => uploadProfilePic({ filePath: '', env: {} }),
    (error) => error.message === 'caminho da imagem é obrigatório',
  )
})

test('uploadProfilePic throws when the file is absent', async () => {
  await assert.rejects(
    () => uploadProfilePic({ filePath: '/tmp/ig-mcp-missing-pic-nope.png', env: {} }),
    (error) => error.message === 'imagem não encontrada: /tmp/ig-mcp-missing-pic-nope.png',
  )
})

test('uploadProfilePic throws when the rupload has no upload_id', async () => {
  const fetchImpl = igFetchFake({
    rupload: jsonResponse({ status: 'ok' }),
    profilePic: profilePicPayload(),
  })
  await assert.rejects(
    async () =>
      uploadProfilePic({
        bytes: PNG_1X1,
        nowMs: 1,
        ...(await authed(fetchImpl)),
      }),
    (error) => error.message === 'upload sem upload_id na resposta',
  )
})

test('uploadProfilePic throws the mutation fail message', async () => {
  const fetchImpl = igFetchFake({
    rupload: { upload_id: '9', status: 'ok' },
    profilePic: jsonResponse({ errors: [{ message: 'spam' }] }),
  })
  await assert.rejects(
    async () =>
      uploadProfilePic({
        bytes: JPEG_1080,
        nowMs: 9,
        ...(await authed(fetchImpl)),
      }),
    (error) => error.message === 'spam',
  )
})

test('uploadProfilePic throws when the mutation payload is empty', async () => {
  const fetchImpl = igFetchFake({
    rupload: { upload_id: '9', status: 'ok' },
    profilePic: jsonResponse({ data: { xdt_user_action_set_profile_pic: null } }),
  })
  await assert.rejects(
    async () =>
      uploadProfilePic({
        bytes: JPEG_1080,
        nowMs: 9,
        ...(await authed(fetchImpl)),
      }),
    (error) => error.message === 'não foi possível trocar a foto: mutação vazia',
  )
})
