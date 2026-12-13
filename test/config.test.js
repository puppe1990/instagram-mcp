import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { readFile, stat } from 'node:fs/promises'

import {
  MISSING_CONFIG_MESSAGE,
  dsUserIdFromCookie,
  loadIgConfig,
  mergeSetCookie,
  requireIgAuth,
  saveIgConfig,
} from '../src/config.js'
import { writeIgConfig } from './factories.js'

test('dsUserIdFromCookie reads the Instagram pk from the cookie', () => {
  assert.equal(
    dsUserIdFromCookie('csrftoken=x; sessionid=s; ds_user_id=37709487880'),
    '37709487880',
  )
  assert.equal(dsUserIdFromCookie('csrftoken=x; sessionid=s'), null)
})

test('loadIgConfig prefers non-empty env cookie over the file', async () => {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=file; sessionid=file' })
  const loaded = await loadIgConfig({
    configPath,
    env: { IG_COOKIE: 'csrftoken=env; sessionid=env' },
  })
  assert.equal(loaded.cookie, 'csrftoken=env; sessionid=env')
})

test('loadIgConfig reads csrf from the cookie when the field is missing', async () => {
  const configPath = await writeIgConfig({ cookie: 'mid=1; csrftoken=abc%2Bdef; sessionid=s' })
  const loaded = await loadIgConfig({ configPath, env: {} })
  assert.equal(loaded.csrf, 'abc+def')
})

test('loadIgConfig reads IG_CONFIG_PATH when configPath is omitted', async () => {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=path; sessionid=path' })
  const loaded = await loadIgConfig({ env: { IG_CONFIG_PATH: configPath } })
  assert.equal(loaded.cookie, 'csrftoken=path; sessionid=path')
  assert.equal(loaded.path, configPath)
})

test('mergeSetCookie updates sessionid and keeps mid without cookie flags', () => {
  const next = mergeSetCookie('csrftoken=old; sessionid=oldsess; ds_user_id=1; mid=keepme', [
    'sessionid=newsess; Path=/; HttpOnly',
    'ds_user_id=99; Path=/',
    'csrftoken=newcsrf; Path=/',
  ])
  assert.equal(next.includes('sessionid=newsess'), true)
  assert.equal(next.includes('ds_user_id=99'), true)
  assert.equal(next.includes('csrftoken=newcsrf'), true)
  assert.equal(next.includes('mid=keepme'), true)
  assert.equal(next.includes('oldsess'), false)
  assert.equal(next.includes('HttpOnly'), false)
  assert.equal(next.includes('Path='), false)
})

test('saveIgConfig writes cookie and csrf at 0600 without dropping other fields', async () => {
  const configPath = await writeIgConfig({ cookie: 'sessionid=old', csrf: 'old', extra: 'keep' })
  await saveIgConfig({ configPath, cookie: 'sessionid=new', csrf: 'newcsrf' })
  const loaded = JSON.parse(await readFile(configPath, 'utf8'))
  assert.equal(loaded.cookie, 'sessionid=new')
  assert.equal(loaded.csrf, 'newcsrf')
  assert.equal(loaded.extra, 'keep')
  const info = await stat(configPath)
  assert.equal(info.mode & 0o777, 0o600)
})

test('requireIgAuth throws the configure message when cookie is missing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ig-mcp-'))
  await assert.rejects(
    () => requireIgAuth({ configPath: join(dir, 'missing.json'), env: {} }),
    (error) => error.message === MISSING_CONFIG_MESSAGE,
  )
})
