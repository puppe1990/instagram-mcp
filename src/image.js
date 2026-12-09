import { readFile } from 'node:fs/promises'

import { igRupload, loadIgPage, wrapNetwork } from './client.js'
import { compactUpload } from './compact.js'
import { IG_ORIGIN } from './constants.js'
import { imageDimensions } from './dimensions.js'

async function readImageBytes(filePath, readFileImpl) {
  const path = String(filePath ?? '').trim()
  if (!path) throw new Error('caminho da imagem é obrigatório')
  try {
    return await readFileImpl(path)
  } catch {
    throw new Error(`imagem não encontrada: ${path}`)
  }
}

function ruploadParams({ uploadId, width, height }) {
  return {
    share_type: 'feed',
    media_type: 1,
    upload_id: String(uploadId),
    upload_media_height: height,
    upload_media_width: width,
    provenance_metadata: '{"origin":["EXTERNAL"]}',
  }
}

function throwIfUploadFail(payload) {
  const uploadId = payload?.upload_id
  if (!uploadId || (payload.status && payload.status !== 'ok')) {
    throw new Error(`upload sem upload_id na resposta`)
  }
  return String(uploadId)
}

/** Rupload a local jpeg/png for a feed post. Returns `{ uploadId, width, height, mime }`.
 * @example await uploadFeedImage({ filePath, fetchImpl, configPath, env: {} })
 */
export async function uploadFeedImage({
  filePath,
  bytes,
  nowMs,
  fetchImpl,
  configPath,
  env,
  readFileImpl = readFile,
} = {}) {
  const opts = { fetchImpl, configPath, env }
  const payload = bytes ?? (await readImageBytes(filePath, readFileImpl))
  const size = imageDimensions(payload)
  const uploadId = String(nowMs ?? Date.now())
  const url = `${IG_ORIGIN}/`
  try {
    const session = await loadIgPage(url, opts)
    const body = await igRupload({
      uploadId,
      bytes: payload,
      mime: size.mime,
      params: ruploadParams({ uploadId, width: size.width, height: size.height }),
      session,
      opts,
    })
    const id = throwIfUploadFail(body)
    return compactUpload({
      uploadId: id,
      status: body.status,
      width: size.width,
      height: size.height,
      mime: size.mime,
    })
  } catch (error) {
    wrapNetwork(error, url)
  }
}
