import assert from 'node:assert/strict'
import test from 'node:test'

import { faker } from '@faker-js/faker'

import {
  compactAccounts,
  compactConvert,
  compactInsights,
  compactMe,
  compactProfilePic,
  compactPublished,
  compactUpload,
} from '../src/compact.js'
import { fakeUsername, formDataPayload } from './factories.js'

test('compactMe keeps public fields and drops email and phone', () => {
  const me = compactMe(formDataPayload())
  assert.deepEqual(me, {
    username: 'purplestockapp',
    fullName: 'Purple Stock',
    biography: 'Sistema de estoque com QR code.',
    externalUrl: '',
    chainingEnabled: true,
  })
  const dumped = JSON.stringify(me)
  assert.equal(dumped.includes('secret@example.com'), false)
  assert.equal(dumped.includes('+5511995597242'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(me, 'email'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(me, 'phone_number'), false)
})

test('compactMe throws when username is missing', () => {
  assert.throws(
    () => compactMe({ form_data: { first_name: 'x' } }),
    (error) => error.message === 'conta sem username na resposta',
  )
})

test('compactMe usa extras.username quando o form omite username', () => {
  const me = compactMe(
    { form_data: { first_name: 'Selo Certo', chaining_enabled: true } },
    { username: 'selo_certo' },
  )
  assert.equal(me.username, 'selo_certo')
  assert.equal(me.fullName, 'Selo Certo')
  assert.equal(me.chainingEnabled, true)
})

test('compactUpload requires upload_id', () => {
  assert.deepEqual(
    compactUpload({
      uploadId: '1796778338666',
      status: 'ok',
      width: 1,
      height: 1,
      mime: 'image/png',
    }),
    {
      uploadId: '1796778338666',
      status: 'ok',
      width: 1,
      height: 1,
      mime: 'image/png',
    },
  )
  assert.throws(
    () => compactUpload({ uploadId: '', status: 'ok' }),
    (error) => error.message === 'upload sem upload_id na resposta',
  )
})

test('compactUpload keeps durationMs on a clips upload', () => {
  assert.equal(
    compactUpload({
      uploadId: '1796907211017',
      status: 'ok',
      width: 1920,
      height: 1080,
      mime: 'video/mp4',
      durationMs: 35749,
    }).durationMs,
    35749,
  )
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      compactUpload({ uploadId: '1', status: 'ok', mime: 'image/png' }),
      'durationMs',
    ),
    false,
  )
})

test('compactAccounts drops pics and fbAccount and marks current', () => {
  const current = fakeUsername()
  let other = fakeUsername()
  if (other === current) other = `${current}x`
  const currentId = String(faker.number.int({ min: 1e9, max: 9e12 }))
  const otherId = String(faker.number.int({ min: 1e9, max: 9e12 }))
  const compact = compactAccounts(
    {
      igAccounts: [
        {
          userId: otherId,
          username: other,
          profilePictureUrl: 'https://instagram.test/a.jpg',
          is2faBypassEligible: true,
        },
        {
          userId: currentId,
          username: current,
          profilePictureUrl: 'https://instagram.test/b.jpg',
          is2faBypassEligible: false,
        },
      ],
      fbAccount: { display_name: 'Secret Face', obfuscated_account_id: '1' },
      status: 'ok',
    },
    { current },
  )
  assert.equal(compact.current, current)
  const self = compact.accounts.find((row) => row.username === current)
  const linked = compact.accounts.find((row) => row.username === other)
  assert.deepEqual(self, { username: current, userId: currentId, current: true })
  assert.deepEqual(linked, { username: other, userId: otherId, current: false })
  const dumped = JSON.stringify(compact)
  assert.equal(dumped.includes('instagram.test'), false)
  assert.equal(dumped.includes('Secret Face'), false)
})

test('compactAccounts prepends the signed-in handle when SSO omits it', () => {
  const current = fakeUsername()
  const other = `${fakeUsername()}z`
  const compact = compactAccounts(
    {
      igAccounts: [{ userId: '9', username: other }],
      status: 'ok',
    },
    { current },
  )
  assert.equal(compact.accounts[0].username, current)
  assert.equal(compact.accounts[0].current, true)
  assert.equal(compact.accounts[0].userId, null)
  assert.equal(compact.accounts[1].username, other)
  assert.equal(compact.accounts[1].current, false)
})

test('compactAccounts throws when SSO is empty and current is missing', () => {
  assert.throws(
    () => compactAccounts({ igAccounts: [], status: 'ok' }),
    (error) => error.message === 'nenhuma conta SSO na resposta',
  )
})

test('compactProfilePic keeps handle and upload fields and drops pic URL', () => {
  const compact = compactProfilePic({
    username: 'selo_certo',
    uploadId: '1797165659080',
    status: 'ok',
    width: 1080,
    height: 1080,
    mime: 'image/jpeg',
  })
  assert.deepEqual(compact, {
    username: 'selo_certo',
    uploadId: '1797165659080',
    status: 'ok',
    width: 1080,
    height: 1080,
    mime: 'image/jpeg',
  })
  assert.throws(
    () => compactProfilePic({ username: '', uploadId: '1', status: 'ok' }),
    (error) => error.message === 'conta sem username na resposta',
  )
})

test('compactPublished builds /p/ or /reels/ from productType', () => {
  assert.equal(
    compactPublished({ shortcode: 'DgtW8njyCTu', mediaId: '1', caption: 'oi' }).url,
    'https://www.instagram.com/p/DgtW8njyCTu/',
  )
  assert.equal(
    compactPublished({ shortcode: 'DgtW8njyCTu', mediaId: '1', productType: 'clips' }).url,
    'https://www.instagram.com/reels/DgtW8njyCTu/',
  )
  assert.throws(
    () => compactPublished({ shortcode: '', mediaId: '1' }),
    (error) => error.message === 'post sem código na resposta',
  )
})

test('compactConvert keeps type and category and drops email and phone', () => {
  const username = fakeUsername()
  const categoryId = String(faker.number.int({ min: 2000, max: 9999 }))
  const compact = compactConvert({
    username,
    accountType: 'business',
    categoryId,
    showCategory: true,
    email: 'secret@example.com',
    phone: '+5511995597242',
  })
  assert.deepEqual(compact, {
    username,
    accountType: 'business',
    categoryId,
    showCategory: true,
    converted: true,
  })
  const dumped = JSON.stringify(compact)
  assert.equal(dumped.includes('secret@example.com'), false)
  assert.equal(dumped.includes('+5511995597242'), false)
  assert.throws(
    () => compactConvert({ username: '', accountType: 'business', categoryId: '1' }),
    (error) => error.message === 'conta sem username na resposta',
  )
})

test('compactInsights keeps dashboard numbers and drops thumbnails', () => {
  const username = fakeUsername()
  const compact = compactInsights({
    username,
    timeframe: 30,
    views: 30,
    viewers: 9,
    reach: 8,
    interactions: 5,
    accountsEngaged: 2,
    profileVisits: 7,
    bioLinkClicks: 1,
    followers: 5,
    viewsByType: { clips: 24, feed: 6, stories: 0 },
    topContent: [
      {
        mediaId: '4051318812682139537',
        productType: 'clips',
        views: 3,
        accountsEngaged: 0,
        takenAt: 1797174882,
        image: 'https://scontent.cdninstagram.com/secret-thumb.jpg',
      },
    ],
  })
  assert.deepEqual(compact, {
    username,
    timeframe: 30,
    views: 30,
    viewers: 9,
    reach: 8,
    interactions: 5,
    accountsEngaged: 2,
    profileVisits: 7,
    bioLinkClicks: 1,
    followers: 5,
    viewsByType: { clips: 24, feed: 6, stories: 0 },
    topContent: [
      {
        mediaId: '4051318812682139537',
        productType: 'clips',
        views: 3,
        accountsEngaged: 0,
        takenAt: 1797174882,
      },
    ],
  })
  const dumped = JSON.stringify(compact)
  assert.equal(dumped.includes('scontent.cdninstagram.com'), false)
  assert.throws(
    () => compactInsights({ username: '', timeframe: 30 }),
    (error) => error.message === 'conta sem username na resposta',
  )
})
