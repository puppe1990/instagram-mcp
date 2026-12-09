import assert from 'node:assert/strict'
import test from 'node:test'

import { SESSION_EXPIRED_MESSAGE } from '../src/constants.js'
import {
  assertLoggedInPage,
  captionFromOgTitle,
  jazoestFromDtsg,
  parsePageTokens,
} from '../src/session.js'
import { homeHtml } from './factories.js'

test('jazoestFromDtsg is 2 plus the sum of char codes', () => {
  const token = 'AQz'
  const sum = [...token].reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
  assert.equal(jazoestFromDtsg(token), `2${sum}`)
})

test('parsePageTokens pulls csrf lsd dtsg rollout claim and owner username', () => {
  const html = homeHtml({
    csrf: 'pagecsrf',
    lsd: 'pagelsd',
    dtsg: 'AQzTok',
    title: 'purplestockapp on Instagram: &quot;hello&quot;',
    username: 'purplestockapp',
    rolloutHash: '1058010724',
    claim: 'hmac.TESTCLAIM',
  })
  const tokens = parsePageTokens(html)
  assert.equal(tokens.csrf, 'pagecsrf')
  assert.equal(tokens.lsd, 'pagelsd')
  assert.equal(tokens.dtsg, 'AQzTok')
  assert.equal(tokens.jazoest, jazoestFromDtsg('AQzTok'))
  assert.equal(tokens.title, 'purplestockapp on Instagram: "hello"')
  assert.equal(tokens.channel, 'purplestockapp')
  assert.equal(tokens.rolloutHash, '1058010724')
  assert.equal(tokens.wwwClaim, 'hmac.TESTCLAIM')
})

test('captionFromOgTitle reads the quoted English and Portuguese titles', () => {
  assert.equal(
    captionFromOgTitle('purplestockapp on Instagram: "Sistema de estoque com QR code."'),
    'Sistema de estoque com QR code.',
  )
  assert.equal(
    captionFromOgTitle('purplestockapp no Instagram: "Sistema de estoque com QR code."'),
    'Sistema de estoque com QR code.',
  )
  assert.equal(captionFromOgTitle('Instagram'), '')
})

test('assertLoggedInPage throws on login redirect and require_login', () => {
  assert.throws(
    () =>
      assertLoggedInPage('<html></html>', 'https://www.instagram.com/accounts/login/?next=/p/x/'),
    (error) => error.message === SESSION_EXPIRED_MESSAGE,
  )
  assert.throws(
    () => assertLoggedInPage('{"require_login": true}', 'https://www.instagram.com/p/x/'),
    (error) => error.message === SESSION_EXPIRED_MESSAGE,
  )
})
