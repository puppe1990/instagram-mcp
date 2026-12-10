import { readFile } from 'node:fs/promises'

import { loadIgPage } from './client.js'
import { resolveCoverBytes } from './clips-cover.js'
import { compactUpload } from './compact.js'
import { IG_ORIGIN } from './constants.js'
import { imageDimensions } from './dimensions.js'
import { wrapNetwork } from './ig-http.js'
import { readLocalBytes } from './read-local-bytes.js'
import { igRupload } from './rupload.js'
import { probeMp4 } from './video-probe.js'

async function readClipsPayload(args) {
  const readFileImpl = args.readFileImpl ?? readFile
  if (args.bytes) return { payload: args.bytes, readFileImpl }
  const payload = await readLocalBytes(args.filePath, readFileImpl, {
    emptyMessage: 'caminho do vídeo é obrigatório',
    missingMessage: 'vídeo não encontrado',
  })
  return { payload, readFileImpl }
}

async function loadClipsBytes(args) {
  const { payload, readFileImpl } = await readClipsPayload(args)
  const size = args.probeVideo ? await args.probeVideo(payload) : probeMp4(payload)
  const cover = await resolveCoverBytes({
    coverPath: args.coverPath,
    coverBytes: args.coverBytes,
    filePath: args.filePath,
    readFileImpl,
    execFileImpl: args.execFileImpl,
  })
  return {
    payload,
    size,
    cover,
    coverSize: imageDimensions(cover),
    uploadId: String(args.nowMs ?? Date.now()),
  }
}

function clipsVideoParams({ uploadId, width, height, durationMs }) {
  return {
    'client-passthrough': '1',
    is_clips_video: '1',
    for_album: false,
    is_sidecar: '0',
    media_type: 2,
    upload_id: String(uploadId),
    upload_media_duration_ms: durationMs,
    upload_media_height: height,
    upload_media_width: width,
    video_format: '',
    video_transform: null,
    provenance_metadata: '{"origin":["EXTERNAL"]}',
  }
}

function clipsCoverParams({ uploadId, width, height }) {
  return {
    media_type: 2,
    upload_id: String(uploadId),
    upload_media_height: height,
    upload_media_width: width,
    provenance_metadata: '{"origin":["EXTERNAL"]}',
  }
}

function throwIfVideoFail(payload) {
  if (payload?.status && payload.status !== 'ok') {
    throw new Error('upload sem upload_id na resposta')
  }
}

function requireCoverUploadId(payload) {
  const uploadId = payload?.upload_id
  if (!uploadId || (payload.status && payload.status !== 'ok')) {
    throw new Error('upload sem upload_id na resposta')
  }
  return String(uploadId)
}

async function ruploadClipsVideo({ uploadId, payload, size, session, opts }) {
  const body = await igRupload({
    uploadId,
    bytes: payload,
    kind: 'video',
    params: clipsVideoParams({
      uploadId,
      width: size.width,
      height: size.height,
      durationMs: size.durationMs,
    }),
    session,
    opts,
  })
  throwIfVideoFail(body)
}

async function ruploadClipsCover({ uploadId, cover, coverSize, session, opts }) {
  const body = await igRupload({
    uploadId,
    bytes: cover,
    mime: coverSize.mime,
    params: clipsCoverParams({
      uploadId,
      width: coverSize.width,
      height: coverSize.height,
    }),
    session,
    opts,
  })
  return requireCoverUploadId(body)
}

function compactClipsUpload(id, size) {
  return compactUpload({
    uploadId: id,
    status: 'ok',
    width: size.width,
    height: size.height,
    mime: 'video/mp4',
    durationMs: size.durationMs,
  })
}

/** Rupload a local mp4 + jpeg cover for a reel. Same Polariz upload_id.
 * @example await uploadClipsVideo({ filePath, coverPath, fetchImpl, configPath, env: {} })
 */
export async function uploadClipsVideo(args = {}) {
  const opts = { fetchImpl: args.fetchImpl, configPath: args.configPath, env: args.env }
  const assets = await loadClipsBytes(args)
  const url = `${IG_ORIGIN}/`
  try {
    const session = await loadIgPage(url, opts)
    await ruploadClipsVideo({ ...assets, session, opts })
    const id = await ruploadClipsCover({ ...assets, session, opts })
    return compactClipsUpload(id, assets.size)
  } catch (error) {
    wrapNetwork(error, url)
  }
}
