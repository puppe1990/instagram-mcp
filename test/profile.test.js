import assert from 'node:assert/strict'
import test from 'node:test'

import { parseProfile } from '../src/profile.js'

test('parseProfile reads @handle and profile URLs', () => {
  assert.equal(parseProfile('@purplestockapp'), 'purplestockapp')
  assert.equal(parseProfile('https://www.instagram.com/purplestockapp'), 'purplestockapp')
  assert.equal(parseProfile('https://www.instagram.com/purplestockapp/'), 'purplestockapp')
  assert.equal(parseProfile('https://www.instagram.com/purplestockapp?hl=pt'), 'purplestockapp')
})

test('parseProfile ignores reel, post, tv URLs and a bare shortcode', () => {
  assert.equal(parseProfile('https://www.instagram.com/reels/Dfsg3wupalP/'), null)
  assert.equal(parseProfile('https://www.instagram.com/p/DgtW8njyCTu/'), null)
  assert.equal(parseProfile('https://www.instagram.com/tv/AbCdEfGhIjK/'), null)
  assert.equal(parseProfile('DgtW8njyCTu'), null)
  assert.equal(parseProfile('Dfsg3wupalP'), null)
})

test('parseProfile rejects reserved paths and junk', () => {
  assert.equal(parseProfile('https://www.instagram.com/explore/'), null)
  assert.equal(parseProfile('https://www.instagram.com/reels/'), null)
  assert.equal(parseProfile('https://youtube.com/@a16z'), null)
  assert.equal(parseProfile(''), null)
})
