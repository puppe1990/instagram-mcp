import assert from 'node:assert/strict'
import test from 'node:test'

import { fetchProfilePosts } from '../src/posts.js'
import {
  feedNode,
  feedPayload,
  formDataPayload,
  igFetchFake,
  threadOpts,
  writeIgConfig,
} from './factories.js'

async function authed(fetchImpl) {
  const configPath = await writeIgConfig({ cookie: 'csrftoken=testcsrf; sessionid=s' })
  return threadOpts(fetchImpl, configPath)
}

test('fetchProfilePosts maps the first grid page from PolarisProfilePostsQuery', async () => {
  const photo = feedNode({
    code: 'DgtW8njyCTu',
    pk: '4047992562744042734',
    caption: 'Sistema de estoque com QR code.',
    product_type: 'feed',
    comment_count: 0,
    like_count: 0,
    taken_at: 1775685601,
  })
  const reel = feedNode({
    code: 'DNYHBPERM5J',
    pk: '2',
    caption: 'clip',
    product_type: 'clips',
    comment_count: 0,
    like_count: 3,
    view_count: 17,
    taken_at: 1775000000,
  })
  const fetchImpl = igFetchFake({
    posts: feedPayload([photo, reel]),
  })
  const result = await fetchProfilePosts('@purplestockapp', await authed(fetchImpl))
  assert.equal(result.username, 'purplestockapp')
  assert.equal(result.truncated, false)
  assert.equal(result.posts.length, 2)
  assert.equal(result.posts[0].shortcode, 'DgtW8njyCTu')
  assert.equal(result.posts[0].url, 'https://www.instagram.com/p/DgtW8njyCTu/')
  assert.equal(result.posts[0].caption, 'Sistema de estoque com QR code.')
  assert.equal(result.posts[0].mediaId, '4047992562744042734')
  assert.equal(result.posts[0].viewCount, null)
  assert.equal(result.posts[0].carouselCount, null)
  assert.equal(result.posts[1].url, 'https://www.instagram.com/reels/DNYHBPERM5J/')
  assert.equal(result.posts[1].viewCount, 17)
  const first = fetchImpl.calls.find((call) => call.friendly === 'PolarisProfilePostsQuery')
  assert.equal(first.variables.username, 'purplestockapp')
  assert.equal(first.variables.data.count, 12)
  assert.equal(
    fetchImpl.calls.some((call) => String(call.parsed.pathname).includes('web_form_data')),
    false,
  )
})

test('fetchProfilePosts paginates with PolarisProfilePostsTabContentQuery_connection', async () => {
  const first = feedNode({ code: 'FirstPost12a' })
  const second = feedNode({ code: 'SecondPost12' })
  const third = feedNode({ code: 'ThirdPost12x' })
  const fetchImpl = igFetchFake({
    posts: feedPayload([first], { cursor: 'CURSOR', hasNext: true }),
    postsPage: feedPayload([second, third], { hasNext: false }),
  })
  const result = await fetchProfilePosts('https://www.instagram.com/purplestockapp/', {
    ...(await authed(fetchImpl)),
    limit: 2,
  })
  assert.equal(result.posts.length, 2)
  assert.equal(result.posts[0].shortcode, 'FirstPost12a')
  assert.equal(result.posts[1].shortcode, 'SecondPost12')
  assert.equal(result.truncated, true)
  const page = fetchImpl.calls.find(
    (call) => call.friendly === 'PolarisProfilePostsTabContentQuery_connection',
  )
  assert.equal(page.variables.after, 'CURSOR')
  assert.equal(page.variables.username, 'purplestockapp')
  assert.equal(page.variables.first, 12)
})

test('fetchProfilePosts without url uses the signed-in username', async () => {
  const fetchImpl = igFetchFake({
    me: formDataPayload({ username: 'purplestockapp' }),
    posts: feedPayload([feedNode({ code: 'DgtW8njyCTu' })]),
  })
  const result = await fetchProfilePosts('', await authed(fetchImpl))
  assert.equal(result.username, 'purplestockapp')
  assert.equal(result.posts[0].shortcode, 'DgtW8njyCTu')
  assert.equal(
    fetchImpl.calls.some((call) => String(call.parsed.pathname).includes('web_form_data')),
    true,
  )
})

test('fetchProfilePosts throws on a bare shortcode', async () => {
  const fetchImpl = igFetchFake({})
  await assert.rejects(
    async () => fetchProfilePosts('Dfsg3wupalP', await authed(fetchImpl)),
    (error) => /perfil inválido: Dfsg3wupalP/.test(error.message),
  )
})
