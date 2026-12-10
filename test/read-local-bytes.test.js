import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { readLocalBytes } from '../src/read-local-bytes.js'

test('readLocalBytes returns the file bytes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ig-mcp-read-'))
  const path = join(dir, 'a.bin')
  await writeFile(path, Buffer.from('abc'))
  const bytes = await readLocalBytes(path, readFile, {
    emptyMessage: 'vazio',
    missingMessage: 'sumiu',
  })
  assert.equal(Buffer.from(bytes).toString(), 'abc')
})

test('readLocalBytes throws emptyMessage when the path is blank', async () => {
  await assert.rejects(
    () =>
      readLocalBytes('  ', async () => Buffer.from('x'), {
        emptyMessage: 'caminho da imagem é obrigatório',
        missingMessage: 'imagem não encontrada',
      }),
    (error) => error.message === 'caminho da imagem é obrigatório',
  )
})

test('readLocalBytes throws missingMessage with the path', async () => {
  await assert.rejects(
    () =>
      readLocalBytes(
        '/tmp/ig-mcp-missing-nope.bin',
        async () => {
          throw new Error('ENOENT')
        },
        {
          emptyMessage: 'vazio',
          missingMessage: 'vídeo não encontrado',
        },
      ),
    (error) => error.message === 'vídeo não encontrado: /tmp/ig-mcp-missing-nope.bin',
  )
})
