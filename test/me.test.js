import assert from 'node:assert/strict'
import test from 'node:test'

import { fetchMe } from '../src/me.js'
import {
  formDataPayload,
  homeHtml,
  igFetchFake,
  jsonResponse,
  threadOpts,
  writeIgConfig,
} from './factories.js'

async function authed(fetchImpl) {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=testcsrf; sessionid=s' })
  return threadOpts(fetchImpl, configPath)
}

test('fetchMe compacta a conta e omite e-mail e telefone', async () => {
  const fetchImpl = igFetchFake({ me: formDataPayload() })
  const me = await fetchMe(await authed(fetchImpl))
  assert.equal(me.username, 'purplestockapp')
  assert.equal(me.fullName, 'Purple Stock')
  assert.equal(me.chainingEnabled, true)
  const dumped = JSON.stringify(me)
  assert.equal(dumped.includes('secret@example.com'), false)
  assert.equal(dumped.includes('+5511995597242'), false)
  const form = fetchImpl.calls.find((call) => call.parsed.pathname.includes('web_form_data'))
  assert.equal(form.method, 'GET')
})

test('fetchMe usa o channel da página quando web_form_data omite username', async () => {
  const fetchImpl = igFetchFake({
    html: homeHtml({ username: 'selo_certo' }),
    me: formDataPayload({ username: '', first_name: 'Selo Certo' }),
  })
  const me = await fetchMe(await authed(fetchImpl))
  assert.equal(me.username, 'selo_certo')
  assert.equal(me.fullName, 'Selo Certo')
})

test('fetchMe throws when the form status is not ok', async () => {
  const fetchImpl = igFetchFake({
    me: jsonResponse({ status: 'fail', message: 'checkpoint' }),
  })
  await assert.rejects(
    async () => fetchMe(await authed(fetchImpl)),
    (error) => error.message === 'não foi possível ler a conta: checkpoint',
  )
})
