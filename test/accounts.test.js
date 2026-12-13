import assert from 'node:assert/strict'
import test from 'node:test'

import { fetchAccounts } from '../src/accounts.js'
import {
  fakeUsername,
  homeHtml,
  igFetchFake,
  jsonResponse,
  ssoUsersPayload,
  threadOpts,
  writeIgConfig,
} from './factories.js'

async function authed(fetchImpl) {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=testcsrf; sessionid=s' })
  return threadOpts(fetchImpl, configPath)
}

test('fetchAccounts POSTs ig_sso_users and marks the signed-in handle', async () => {
  const other = fakeUsername()
  const fetchImpl = igFetchFake({
    html: homeHtml({ username: 'purplestockapp' }),
    ssoUsers: ssoUsersPayload([
      { userId: '65017180267', username: other },
      { userId: '62714346209', username: 'purplestockapp' },
    ]),
  })
  const result = await fetchAccounts(await authed(fetchImpl))
  assert.equal(result.current, 'purplestockapp')
  const self = result.accounts.find((row) => row.username === 'purplestockapp')
  assert.equal(self.current, true)
  assert.equal(self.userId, '62714346209')
  const dumped = JSON.stringify(result)
  assert.equal(dumped.includes('instagram.test'), false)
  assert.equal(dumped.includes('Secret Face'), false)
  const post = fetchImpl.calls.find(
    (call) => call.parsed.pathname === '/api/v1/web/fxcal/ig_sso_users/',
  )
  assert.equal(post.method, 'POST')
  assert.equal(post.params.get('fb_dtsg'), 'AQzTestToken')
  assert.equal(Boolean(post.params.get('jazoest')), true)
  assert.equal(post.params.has('igUsername'), false)
})

test('fetchAccounts prepends the page channel when SSO omits it', async () => {
  const other = fakeUsername()
  const fetchImpl = igFetchFake({
    html: homeHtml({ username: 'purplestockapp' }),
    ssoUsers: ssoUsersPayload([{ userId: '9', username: other }]),
  })
  const result = await fetchAccounts(await authed(fetchImpl))
  assert.equal(result.accounts[0].username, 'purplestockapp')
  assert.equal(result.accounts[0].current, true)
  assert.equal(result.accounts[1].username, other)
})

test('fetchAccounts throws when SSO status is not ok', async () => {
  const fetchImpl = igFetchFake({
    ssoUsers: jsonResponse({ status: 'fail', message: 'checkpoint' }),
  })
  await assert.rejects(
    async () => fetchAccounts(await authed(fetchImpl)),
    (error) => error.message === 'não foi possível listar as contas: checkpoint',
  )
})
