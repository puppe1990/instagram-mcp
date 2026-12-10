import { readFile } from 'node:fs/promises'

import { loadIgPage } from './client.js'
import { compactUpload } from './compact.js'
import { IG_ORIGIN } from './constants.js'
import { imageDimensions } from './dimensions.js'
import { wrapNetwork } from './ig-http.js'
import { readLocalBytes } from './read-local-bytes.js'
import { igRupload } from './rupload.js'

async function loadImageBytes({ filePath, bytes, readFileImpl = readFile }) {
  return (
    bytes ??
    (await readLocalBytes(filePath, readFileImpl, {
      emptyMessage: 'caminho da imagem é obrigatório',
      missingMessage: 'imagem não encontrada',
    }))
  )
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

function requirePhotoUploadId(payload) {
  const uploadId = payload?.upload_id
  if (!uploadId || (payload.status && payload.status !== 'ok')) {
    throw new Error('upload sem upload_id na resposta')
  }
  return String(uploadId)
}

function compactPhotoUpload(body, size) {
  return compactUpload({
    uploadId: requirePhotoUploadId(body),
    status: body.status,
    width: size.width,
    height: size.height,
    mime: size.mime,
  })
}

async function ruploadFeedPhoto({ payload, size, uploadId, opts, url }) {
  const session = await loadIgPage(url, opts)
  const body = await igRupload({
    uploadId,
    bytes: payload,
    mime: size.mime,
    params: ruploadParams({ uploadId, width: size.width, height: size.height }),
    session,
    opts,
  })
  return compactPhotoUpload(body, size)
}

/** Rupload a local jpeg/png for a feed post. Returns `{ uploadId, width, height, mime }`.
 * @example await uploadFeedImage({ filePath, fetchImpl, configPath, env: {} })
 */
export async function uploadFeedImage(args = {}) {
  const opts = { fetchImpl: args.fetchImpl, configPath: args.configPath, env: args.env }
  const payload = await loadImageBytes(args)
  const size = imageDimensions(payload)
  const url = `${IG_ORIGIN}/`
  try {
    return await ruploadFeedPhoto({
      payload,
      size,
      uploadId: String(args.nowMs ?? Date.now()),
      opts,
      url,
    })
  } catch (error) {
    wrapNetwork(error, url)
  }
}
