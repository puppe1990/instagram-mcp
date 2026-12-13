import assert from 'node:assert/strict'
import test from 'node:test'

import { IgHttpError, headerSetCookies, parseJson, wrapNetwork } from '../src/ig-http.js'

test('parseJson strips the for (;;); anti-hijack prefix', () => {
  assert.deepEqual(parseJson('for (;;);{"data":{"ok":true}}'), { data: { ok: true } })
  assert.equal(parseJson('not-json'), null)
})

test('wrapNetwork maps fetch TypeError to Instagram indisponível', () => {
  assert.throws(
    () => wrapNetwork(new TypeError('fetch failed'), 'https://www.instagram.com/'),
    (error) => error.message === 'Instagram indisponível em https://www.instagram.com/',
  )
})

test('headerSetCookies reads multiple Set-Cookie lines', () => {
  const headers = new Headers()
  headers.append('set-cookie', 'sessionid=newsess; Path=/; HttpOnly')
  headers.append('set-cookie', 'ds_user_id=99; Path=/')
  assert.deepEqual(headerSetCookies(headers), [
    'sessionid=newsess; Path=/; HttpOnly',
    'ds_user_id=99; Path=/',
  ])
})

test('wrapNetwork rethrows IgHttpError unchanged', () => {
  const error = new IgHttpError(500, '/api/graphql')
  assert.throws(
    () => wrapNetwork(error, 'https://www.instagram.com/'),
    (caught) => caught === error,
  )
})
