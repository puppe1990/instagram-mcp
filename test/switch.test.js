import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { faker } from '@faker-js/faker'

import { loadIgConfig } from '../src/config.js'
import { switchAccount } from '../src/switch.js'
import {
  fakeUsername,
  homeHtml,
  igFetchFake,
  jsonResponse,
  setCookieResponse,
  ssoLoginPayload,
  threadOpts,
  writeIgConfig,
} from './factories.js'

async function authed(fetchImpl, cookie = 'csrftoken=testcsrf; sessionid=oldsess; mid=keepme') {
  const configPath = await writeIgConfig({ cookie, csrf: 'testcsrf' })
  return threadOpts(fetchImpl, configPath)
}

function loginOk(username) {
  const sessionid = faker.string.alphanumeric(12)
  const userId = String(faker.number.int({ min: 1e9, max: 9e12 }))
  const csrf = faker.string.alphanumeric(8)
  return {
    username,
    sessionid,
    userId,
    csrf,
    response: setCookieResponse(ssoLoginPayload(), [
      `sessionid=${sessionid}; Path=/; HttpOnly`,
      `ds_user_id=${userId}; Path=/`,
      `csrftoken=${csrf}; Path=/`,
    ]),
  }
}

test('switchAccount requires username', async () => {
  const fetchImpl = igFetchFake({ ssoLogin: ssoLoginPayload() })
  await assert.rejects(
    async () => switchAccount({ username: '  ', ...(await authed(fetchImpl)) }),
    (error) => error.message === 'username é obrigatório',
  )
})

test('switchAccount POSTs ig_sso_login and persists Set-Cookie', async () => {
  const username = fakeUsername()
  const waterfallId = faker.string.uuid()
  const login = loginOk(username)
  const fetchImpl = igFetchFake({
    html: homeHtml({ username: 'purplestockapp' }),
    ssoLogin: login.response,
  })
  const opts = await authed(fetchImpl)
  const result = await switchAccount({ username: `@${username}`, waterfallId, ...opts })
  assert.deepEqual(result, { username, switched: true })
  const dumped = JSON.stringify(result)
  assert.equal(dumped.includes(login.sessionid), false)
  const post = fetchImpl.calls.find(
    (call) => call.parsed.pathname === '/api/v1/web/fxcal/ig_sso_login/',
  )
  assert.equal(post.method, 'POST')
  assert.equal(post.params.get('igUsername'), username)
  assert.equal(post.params.get('waterfall_id'), waterfallId)
  assert.equal(post.params.get('fb_dtsg'), 'AQzTestToken')
  const file = JSON.parse(await readFile(opts.configPath, 'utf8'))
  assert.equal(file.cookie.includes(`sessionid=${login.sessionid}`), true)
  assert.equal(file.cookie.includes(`ds_user_id=${login.userId}`), true)
  assert.equal(file.cookie.includes('mid=keepme'), true)
  assert.equal(file.cookie.includes('oldsess'), false)
  assert.equal(file.csrf, login.csrf)
  const loaded = await loadIgConfig({ configPath: opts.configPath, env: {} })
  assert.equal(loaded.cookie.includes(login.sessionid), true)
})

test('switchAccount throws the failure_message when SSO rejects the switch', async () => {
  const fetchImpl = igFetchFake({
    ssoLogin: jsonResponse({
      authenticated: false,
      failure_message: 'checkpoint_required',
      status: 'ok',
    }),
  })
  await assert.rejects(
    async () => switchAccount({ username: fakeUsername(), ...(await authed(fetchImpl)) }),
    (error) => error.message === 'não foi possível trocar de conta: checkpoint_required',
  )
})

test('switchAccount throws when Set-Cookie has no sessionid', async () => {
  const fetchImpl = igFetchFake({
    ssoLogin: setCookieResponse(ssoLoginPayload(), ['ds_user_id=1; Path=/']),
  })
  await assert.rejects(
    async () => switchAccount({ username: fakeUsername(), ...(await authed(fetchImpl)) }),
    (error) => error.message === 'troca sem sessionid no Set-Cookie',
  )
})

test('switchAccount flags envCookieWins when IG_COOKIE is set', async () => {
  const username = fakeUsername()
  const login = loginOk(username)
  const fetchImpl = igFetchFake({ ssoLogin: login.response })
  const configPath = await writeIgConfig({ cookie: 'csrftoken=testcsrf; sessionid=oldsess' })
  const result = await switchAccount({
    username,
    fetchImpl,
    configPath,
    env: { IG_COOKIE: 'csrftoken=testcsrf; sessionid=envsess' },
  })
  assert.equal(result.switched, true)
  assert.equal(result.envCookieWins, true)
  const file = JSON.parse(await readFile(configPath, 'utf8'))
  assert.equal(file.cookie.includes(login.sessionid), true)
})
