import assert from 'node:assert/strict'
import test from 'node:test'

import { IgHttpError, parseJson, wrapNetwork } from '../src/ig-http.js'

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

test('wrapNetwork rethrows IgHttpError unchanged', () => {
  const error = new IgHttpError(500, '/api/graphql')
  assert.throws(
    () => wrapNetwork(error, 'https://www.instagram.com/'),
    (caught) => caught === error,
  )
})
