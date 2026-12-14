import assert from 'node:assert/strict'
import test from 'node:test'

import { faker } from '@faker-js/faker'

import { fetchInsights, insightsPeriod } from '../src/insights.js'
import {
  fakeUsername,
  homeHtml,
  igFetchFake,
  insightsFollowersPayload,
  insightsInteractionsPayload,
  insightsProfilePayload,
  insightsRoutes,
  insightsTopInteractionsPayload,
  insightsTopMediaNode,
  insightsTopViewsPayload,
  insightsViewsByContentPayload,
  insightsViewsPayload,
  threadOpts,
  writeIgConfig,
} from './factories.js'

const USER_ID = '37709487880'
const NOW_MS = 1797181457433

async function authed(
  fetchImpl,
  cookie = `csrftoken=testcsrf; sessionid=s; ds_user_id=${USER_ID}`,
) {
  const configPath = await writeIgConfig({ cookie })
  return threadOpts(fetchImpl, configPath)
}

test('insightsPeriod uses PST8PDT start of day and includes the current day', () => {
  const period = insightsPeriod(30, NOW_MS)
  assert.equal(period.currentPeriodStart, 1794556800)
  assert.equal(period.currentPeriodEnd, 1797235199)
  assert.equal(period.rollingStart, 1794589457)
  assert.equal(period.rollingEnd, 1797181457)
})

test('insightsPeriod keeps posts published today inside the window', () => {
  const nowMs = 1797278324728
  const period = insightsPeriod(30, nowMs)
  const publishedToday = 1797251320
  assert.ok(publishedToday >= period.currentPeriodStart)
  assert.ok(publishedToday <= period.currentPeriodEnd)
})

test('fetchInsights requires ds_user_id on the cookie', async () => {
  const fetchImpl = igFetchFake(insightsRoutes())
  await assert.rejects(
    async () =>
      fetchInsights({
        ...(await authed(fetchImpl, 'csrftoken=testcsrf; sessionid=s')),
      }),
    (error) => error.message === 'ds_user_id ausente no cookie',
  )
})

test('fetchInsights rejects an unknown timeframe', async () => {
  const fetchImpl = igFetchFake(insightsRoutes())
  await assert.rejects(
    async () => fetchInsights({ timeframe: 45, ...(await authed(fetchImpl)) }),
    (error) => error.message === 'timeframe inválido: 45 (esperado 7, 14, 30 ou 90)',
  )
})

test('fetchInsights POSTs Polariz account queries and keeps the compact', async () => {
  const username = fakeUsername()
  const mediaId = String(faker.number.int({ min: 1e15, max: 9e15 }))
  const node = insightsTopMediaNode({ mediaId, views: 16, accountsEngaged: 2 })
  const fetchImpl = igFetchFake({
    html: homeHtml({ username }),
    ...insightsRoutes({
      insightsViews: insightsViewsPayload({ views: 30, viewers: 9, reach: 8 }),
      insightsInteractions: insightsInteractionsPayload({
        interactions: 5,
        accountsEngaged: 2,
      }),
      insightsProfile: insightsProfilePayload({ profileVisits: 7, bioLinkClicks: 1 }),
      insightsFollowers: insightsFollowersPayload({ followers: 5, userId: USER_ID }),
      insightsViewsByContent: insightsViewsByContentPayload([
        { dimension_values: ['CLIPS'], value: 24 },
        { dimension_values: ['FEED'], value: 6 },
      ]),
      insightsTopViews: insightsTopViewsPayload([node]),
      insightsTopInteractions: insightsTopInteractionsPayload([node]),
    }),
  })
  const result = await fetchInsights({
    timeframe: 30,
    nowMs: NOW_MS,
    ...(await authed(fetchImpl)),
  })
  assert.deepEqual(result, {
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
    viewsByType: { clips: 24, feed: 6, carousel: 0, stories: 0, other: 0 },
    topContent: [
      {
        mediaId,
        productType: 'clips',
        views: 16,
        accountsEngaged: 2,
        takenAt: 1797174882,
      },
    ],
  })
  const dumped = JSON.stringify(result)
  assert.equal(dumped.includes('scontent.cdninstagram.com'), false)
  const views = fetchImpl.calls.find((call) => call.friendly === 'PolarisAccountInsightsViewsQuery')
  assert.equal(views.method, 'POST')
  assert.equal(views.parsed.pathname, '/api/graphql')
  assert.equal(views.variables.query_params.access_token, '')
  assert.equal(views.variables.query_params.id, USER_ID)
  assert.equal(views.variables.currentPeriodStart, 1794556800)
  assert.equal(views.variables.currentPeriodEnd, 1797235199)
  const followers = fetchImpl.calls.find(
    (call) => call.friendly === 'PolarisAccountInsightsFollowersQuery',
  )
  assert.equal(followers.variables.userID, USER_ID)
  const top = fetchImpl.calls.find(
    (call) => call.friendly === 'PolarisAccountInsightsTopContentByViewsQuery',
  )
  assert.equal(top.variables.num_of_top_media, 5)
  assert.equal(top.variables.query_saber_real_time, false)
  assert.equal(top.variables.currentPeriodStart, 1794589457)
  assert.equal(top.variables.currentPeriodEnd, 1797181457)
  assert.equal(
    fetchImpl.calls.some((call) => call.friendly === 'PolarisAccountInsightsConversationsQuery'),
    false,
  )
})

test('fetchInsights maps the numeric media-type codes from views by content', async () => {
  const fetchImpl = igFetchFake({
    html: homeHtml({ username: 'purplestockapp' }),
    ...insightsRoutes({
      insightsViewsByContent: insightsViewsByContentPayload([
        { dimension_values: ['16', '1'], value: 51 },
        { dimension_values: ['9', '2'], value: 5 },
        { dimension_values: ['2', '1'], value: 3 },
        { dimension_values: ['7', '1'], value: 2 },
      ]),
    }),
  })
  const result = await fetchInsights({
    timeframe: 30,
    nowMs: NOW_MS,
    ...(await authed(fetchImpl)),
  })
  assert.deepEqual(result.viewsByType, {
    clips: 51,
    feed: 3,
    carousel: 5,
    stories: 0,
    other: 2,
  })
})

test('fetchInsights throws when the account is not professional', async () => {
  const fetchImpl = igFetchFake({
    ...insightsRoutes(),
    insightsViews: {
      data: { user: { __typename: 'XFBInstagramUserV2', business_manager: null } },
    },
  })
  await assert.rejects(
    async () => fetchInsights({ ...(await authed(fetchImpl)) }),
    (error) => error.message === 'insights só na conta profissional (Business ou Creator)',
  )
})
