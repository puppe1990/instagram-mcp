import assert from 'node:assert/strict'
import test from 'node:test'

import { faker } from '@faker-js/faker'

import { convertAccount } from '../src/convert.js'
import {
  fakeUsername,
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

test('convertAccount requires categoryId', async () => {
  const fetchImpl = igFetchFake({ convert: { status: 'ok' } })
  await assert.rejects(
    async () => convertAccount({ categoryId: '  ', ...(await authed(fetchImpl)) }),
    (error) => error.message === 'categoryId é obrigatório',
  )
})

test('convertAccount rejects an unknown accountType', async () => {
  const fetchImpl = igFetchFake({ convert: { status: 'ok' } })
  await assert.rejects(
    async () =>
      convertAccount({
        accountType: 'personal',
        categoryId: '2211',
        ...(await authed(fetchImpl)),
      }),
    (error) => error.message === 'tipo de conta inválido: personal (esperado business ou creator)',
  )
})

test('convertAccount POSTs Polariz convert_account as business and keeps the compact', async () => {
  const username = fakeUsername()
  const categoryId = String(faker.number.int({ min: 2000, max: 9999 }))
  const fetchImpl = igFetchFake({
    html: homeHtml({ username }),
    convert: {
      status: 'ok',
      user: { username, email: 'secret@example.com', phone_number: '+5511995597242' },
    },
  })
  const result = await convertAccount({ categoryId, ...(await authed(fetchImpl)) })
  assert.deepEqual(result, {
    username,
    accountType: 'business',
    categoryId,
    showCategory: true,
    converted: true,
  })
  const dumped = JSON.stringify(result)
  assert.equal(dumped.includes('secret@example.com'), false)
  assert.equal(dumped.includes('+5511995597242'), false)
  const post = fetchImpl.calls.find(
    (call) => call.parsed.pathname === '/api/v1/business/account/convert_account/',
  )
  assert.equal(post.method, 'POST')
  assert.equal(post.params.get('entry_point'), 'ig_web_settings')
  assert.equal(post.params.get('to_account_type'), '2')
  assert.equal(post.params.get('category_id'), categoryId)
  assert.equal(post.params.get('should_show_category'), '1')
  assert.equal(post.params.get('set_public'), 'true')
  assert.equal(post.params.get('should_bypass_contact_check'), 'true')
  assert.equal(post.params.get('create_business_id'), 'false')
  assert.equal(post.params.get('preferred_business_id'), null)
  assert.equal(post.params.get('public_phone_number'), null)
  assert.equal(
    fetchImpl.calls.some(
      (call) => call.parsed.pathname === '/api/v1/accounts/update_business_info/',
    ),
    false,
  )
})

test('convertAccount sends creator as to_account_type 3 and hides the category', async () => {
  const categoryId = String(faker.number.int({ min: 2000, max: 9999 }))
  const fetchImpl = igFetchFake({ convert: { status: 'ok' } })
  const result = await convertAccount({
    accountType: 'creator',
    categoryId,
    showCategory: false,
    ...(await authed(fetchImpl)),
  })
  assert.equal(result.accountType, 'creator')
  assert.equal(result.showCategory, false)
  const post = fetchImpl.calls.find(
    (call) => call.parsed.pathname === '/api/v1/business/account/convert_account/',
  )
  assert.equal(post.params.get('to_account_type'), '3')
  assert.equal(post.params.get('should_show_category'), '0')
})

test('convertAccount throws the fail message', async () => {
  const fetchImpl = igFetchFake({
    convert: jsonResponse({ status: 'fail', message: 'already professional' }),
  })
  await assert.rejects(
    async () => convertAccount({ categoryId: '2211', ...(await authed(fetchImpl)) }),
    (error) => error.message === 'não foi possível converter: already professional',
  )
})
