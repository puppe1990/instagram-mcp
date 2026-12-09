import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { MISSING_CONFIG_MESSAGE, loadIgConfig, requireIgAuth } from '../src/config.js'
import { writeIgConfig } from './factories.js'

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

test('requireIgAuth throws the configure message when cookie is missing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ig-mcp-'))
  await assert.rejects(
    () => requireIgAuth({ configPath: join(dir, 'missing.json'), env: {} }),
    (error) => error.message === MISSING_CONFIG_MESSAGE,
  )
})
