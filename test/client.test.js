import assert from 'node:assert/strict'
import test from 'node:test'

import { igGraphql, loadIgPage } from '../src/client.js'
import { IgHttpError } from '../src/ig-http.js'
import { SESSION_EXPIRED_MESSAGE } from '../src/constants.js'
import {
  homeHtml,
  htmlResponse,
  igFetchFake,
  jsonResponse,
  threadOpts,
  writeIgConfig,
} from './factories.js'

async function authed(fetchImpl) {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=pagecsrf; sessionid=s' })
  return threadOpts(fetchImpl, configPath)
}

test('loadIgPage returns tokens html and claim from the page', async () => {
  const fetchImpl = igFetchFake({
    html: homeHtml({ csrf: 'pagecsrf', dtsg: 'AQzTok', claim: 'hmac.TESTCLAIM' }),
  })
  const session = await loadIgPage('https://www.instagram.com/', await authed(fetchImpl))
  assert.equal(session.csrf, 'pagecsrf')
  assert.equal(session.dtsg, 'AQzTok')
  assert.equal(session.wwwClaim, 'hmac.TESTCLAIM')
  assert.match(session.html, /csrf_token/)
})

test('loadIgPage prefers x-ig-set-www-claim over the HTML claim', async () => {
  const fetchImpl = igFetchFake({
    html: homeHtml({ claim: 'hmac.HTML' }),
    htmlHeaders: { 'x-ig-set-www-claim': 'hmac.HEADER' },
  })
  const session = await loadIgPage('https://www.instagram.com/', await authed(fetchImpl))
  assert.equal(session.wwwClaim, 'hmac.HEADER')
})

test('loadIgPage maps login HTML to the session expired message', async () => {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=x; sessionid=s' })
  const fetchImpl = async () =>
    htmlResponse('<html></html>', {
      url: 'https://www.instagram.com/accounts/login/',
    })
  await assert.rejects(
    () =>
      loadIgPage('https://www.instagram.com/', {
        fetchImpl,
        configPath,
        env: {},
      }),
    (error) => error.message === SESSION_EXPIRED_MESSAGE,
  )
})

test('igGraphql strips the for (;;); prefix and returns data', async () => {
  const fetchImpl = igFetchFake({
    html: homeHtml(),
    posts: `for (;;);${JSON.stringify({ data: { ok: true } })}`,
  })
  const opts = await authed(fetchImpl)
  const session = await loadIgPage('https://www.instagram.com/', opts)
  const json = await igGraphql('posts', { username: 'purplestockapp' }, session, opts)
  assert.equal(json.data.ok, true)
  const call = fetchImpl.calls.find((item) => item.friendly === 'PolarisProfilePostsQuery')
  assert.equal(call.params.get('doc_id'), '28799618243050172')
})

test('igGraphql throws HTTP status path on a failed GraphQL POST', async () => {
  const fetchImpl = igFetchFake({
    html: homeHtml(),
    posts: jsonResponse({ data: {} }, 500),
  })
  const opts = await authed(fetchImpl)
  const session = await loadIgPage('https://www.instagram.com/', opts)
  await assert.rejects(
    () => igGraphql('posts', { username: 'x' }, session, opts),
    (error) => error instanceof IgHttpError && error.message === 'HTTP 500 /api/graphql',
  )
})
