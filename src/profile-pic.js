import { readFile } from 'node:fs/promises'

import { igGraphql, loadIgPage } from './client.js'
import { compactProfilePic } from './compact.js'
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

function mutationPayload(json) {
  const data = json?.data
  if (!data || typeof data !== 'object') {
    const reason = json?.errors?.[0]?.message || json?.status || 'resposta vazia'
    throw new Error(`não foi possível trocar a foto: ${reason}`)
  }
  const payload = Object.values(data)[0]
  if (payload == null) throw new Error('não foi possível trocar a foto: mutação vazia')
  return payload
}

function compactAfterMutation({ session, uploadId, size, json }) {
  mutationPayload(json)
  return compactProfilePic({
    username: session.channel,
    uploadId,
    status: json.status || 'ok',
    width: size.width,
    height: size.height,
    mime: size.mime,
  })
}

async function mutateProfilePic({ session, uploadId, size, opts }) {
  const json = await igGraphql('profilePic', { upload_id: uploadId }, session, opts)
  return compactAfterMutation({ session, uploadId, size, json })
}

async function ruploadProfilePhoto({ payload, size, uploadId, opts, url }) {
  const session = await loadIgPage(url, opts)
  const body = await igRupload({
    uploadId,
    bytes: payload,
    mime: size.mime,
    params: ruploadParams({ uploadId, width: size.width, height: size.height }),
    session,
    opts,
  })
  return mutateProfilePic({
    session,
    uploadId: requirePhotoUploadId(body),
    size,
    opts,
  })
}

/** Rupload a local jpeg/png then GraphQL PolarisUserActionSetProfilePicMutation.
 * Brave hopper 2026-12-13: rupload without share_type, variables `{ upload_id }`.
 * @example await uploadProfilePic({ filePath, fetchImpl, configPath, env: {} })
 */
export async function uploadProfilePic(args = {}) {
  const opts = { fetchImpl: args.fetchImpl, configPath: args.configPath, env: args.env }
  const payload = await loadImageBytes(args)
  const size = imageDimensions(payload)
  const url = `${IG_ORIGIN}/`
  try {
    return await ruploadProfilePhoto({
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
