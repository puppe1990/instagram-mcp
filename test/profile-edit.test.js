import assert from 'node:assert/strict'
import test from 'node:test'

import { editProfile } from '../src/profile-edit.js'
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

test('editProfile GETs the form then POSTs the merge without email or phone', async () => {
  const fetchImpl = igFetchFake({
    me: formDataPayload(),
    edit: { status: 'ok' },
  })
  const result = await editProfile({
    biography: 'Estoque com QR code. 7 dias grátis.',
    externalUrl: 'https://www.purplestock.com.br',
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.username, 'purplestockapp')
  assert.equal(result.fullName, 'Purple Stock')
  assert.equal(result.biography, 'Estoque com QR code. 7 dias grátis.')
  assert.equal(result.externalUrl, 'https://www.purplestock.com.br')
  const dumped = JSON.stringify(result)
  assert.equal(dumped.includes('secret@example.com'), false)
  const post = fetchImpl.calls.find((call) => call.parsed.pathname === '/api/v1/web/accounts/edit/')
  assert.equal(post.method, 'POST')
  assert.equal(post.params.get('biography'), 'Estoque com QR code. 7 dias grátis.')
  assert.equal(post.params.get('external_url'), 'https://www.purplestock.com.br')
  assert.equal(post.params.get('username'), 'purplestockapp')
  assert.equal(post.params.get('first_name'), 'Purple Stock')
  assert.equal(post.params.get('chaining_enabled'), 'true')
  assert.equal(post.params.get('email'), null)
  assert.equal(post.params.get('phone_number'), null)
})

test('editProfile sends chaining_enabled as true or false', async () => {
  const fetchImpl = igFetchFake({ me: formDataPayload(), edit: { status: 'ok' } })
  await editProfile({ chainingEnabled: false, ...(await authed(fetchImpl)) })
  const post = fetchImpl.calls.find((call) => call.parsed.pathname === '/api/v1/web/accounts/edit/')
  assert.equal(post.params.get('chaining_enabled'), 'false')
})

test('editProfile usa o channel da página quando o form omite username', async () => {
  const fetchImpl = igFetchFake({
    html: homeHtml({ username: 'selo_certo' }),
    me: formDataPayload({ username: '', first_name: 'Selo Certo' }),
    edit: { status: 'ok' },
  })
  const result = await editProfile({
    biography: 'Sistema pra oficina de recarga.',
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.username, 'selo_certo')
  const post = fetchImpl.calls.find((call) => call.parsed.pathname === '/api/v1/web/accounts/edit/')
  assert.equal(post.params.get('username'), 'selo_certo')
  assert.equal(post.params.get('biography'), 'Sistema pra oficina de recarga.')
})

test('editProfile throws when no patch field is given', async () => {
  await assert.rejects(
    () => editProfile({ env: {} }),
    (error) => error.message === 'informe biography, firstName, username ou externalUrl',
  )
})

test('editProfile throws the edit fail message', async () => {
  const fetchImpl = igFetchFake({
    me: formDataPayload(),
    edit: jsonResponse({ status: 'fail', message: 'username taken' }),
  })
  await assert.rejects(
    async () => editProfile({ username: 'taken', ...(await authed(fetchImpl)) }),
    (error) => error.message === 'não foi possível editar: username taken',
  )
})
