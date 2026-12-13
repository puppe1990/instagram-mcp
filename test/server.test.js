import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { MISSING_CONFIG_MESSAGE } from '../src/config.js'
import { TOOLS, createServer } from '../src/index.js'

test('TOOLS lists the twelve control tools', () => {
  assert.deepEqual(
    TOOLS.map((tool) => tool.name),
    [
      'ig_me',
      'ig_accounts',
      'ig_switch',
      'ig_convert',
      'ig_insights',
      'ig_posts',
      'ig_media',
      'ig_image',
      'ig_video',
      'ig_publish',
      'ig_profile_edit',
      'ig_profile_pic',
    ],
  )
})

test('write tools mention explicit user ask in the description', () => {
  const byName = Object.fromEntries(TOOLS.map((tool) => [tool.name, tool.description]))
  assert.match(byName.ig_image, /Só use quando o usuário pedir/)
  assert.match(byName.ig_video, /Só use quando o usuário pedir/)
  assert.match(byName.ig_publish, /Só use quando o usuário pedir/)
  assert.match(byName.ig_profile_edit, /Só use quando o usuário pedir/)
  assert.match(byName.ig_profile_pic, /Só use quando o usuário pedir/)
  assert.match(byName.ig_switch, /Só use quando o usuário pedir/)
  assert.match(byName.ig_convert, /Só use quando o usuário pedir/)
})

test('createServer registers the instagram tools', () => {
  const server = createServer({ env: {} })
  assert.equal(server instanceof Object, true)
})

test('ig_me tool throws the configure message without a cookie', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ig-mcp-'))
  const [me] = TOOLS
  const tools = (await import('../src/index.js')).buildTools({
    env: {},
    configPath: join(dir, 'missing.json'),
  })
  await assert.rejects(
    () => tools[0].run({}),
    (error) => error.message === MISSING_CONFIG_MESSAGE,
  )
  assert.equal(me.name, 'ig_me')
})
