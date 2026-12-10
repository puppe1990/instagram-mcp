import { execFile } from 'node:child_process'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

import { igRupload, loadIgPage, wrapNetwork } from './client.js'
import { compactUpload } from './compact.js'
import { IG_ORIGIN } from './constants.js'
import { imageDimensions } from './dimensions.js'
import { probeMp4 } from './video-probe.js'

const execFileAsync = promisify(execFile)

async function readVideoBytes(filePath, readFileImpl) {
  const path = String(filePath ?? '').trim()
  if (!path) throw new Error('caminho do vídeo é obrigatório')
  try {
    return await readFileImpl(path)
  } catch {
    throw new Error(`vídeo não encontrado: ${path}`)
  }
}

async function readCoverFile(filePath, readFileImpl) {
  const path = String(filePath ?? '').trim()
  try {
    return await readFileImpl(path)
  } catch {
    throw new Error(`capa não encontrada: ${path}`)
  }
}

const COVER_WIDTH = 1080
const COVER_HEIGHT = 1920
const COVER_FILTER = `scale=${COVER_WIDTH}:${COVER_HEIGHT}:force_original_aspect_ratio=decrease,pad=${COVER_WIDTH}:${COVER_HEIGHT}:(ow-iw)/2:(oh-ih)/2`

async function extractCoverJpeg(filePath, execFileImpl) {
  const dir = await mkdtemp(join(tmpdir(), 'ig-mcp-cover-'))
  const out = join(dir, 'cover.jpg')
  try {
    await execFileImpl('ffmpeg', [
      '-y',
      '-ss',
      '0',
      '-i',
      filePath,
      '-frames:v',
      '1',
      '-q:v',
      '2',
      '-pix_fmt',
      'yuvj420p',
      '-vf',
      COVER_FILTER,
      out,
    ])
    return await readFile(out)
  } catch {
    throw new Error('capa do reel é obrigatória (jpeg) ou instale ffmpeg')
  }
}

async function resolveCoverBytes({ coverPath, coverBytes, filePath, readFileImpl, execFileImpl }) {
  if (coverBytes) return coverBytes
  if (coverPath) return readCoverFile(coverPath, readFileImpl)
  if (!filePath) throw new Error('capa do reel é obrigatória (jpeg) ou instale ffmpeg')
  return extractCoverJpeg(filePath, execFileImpl)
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

function throwIfCoverFail(payload) {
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

async function ruploadClipsCover({ uploadId, cover, coverMime, coverSize, session, opts }) {
  const body = await igRupload({
    uploadId,
    bytes: cover,
    mime: coverMime,
    params: clipsCoverParams({
      uploadId,
      width: coverSize.width,
      height: coverSize.height,
    }),
    session,
    opts,
  })
  return throwIfCoverFail(body)
}

/** Rupload a local mp4 + jpeg cover for a reel. Same Polariz upload_id.
 * @example await uploadClipsVideo({ filePath, coverPath, fetchImpl, configPath, env: {} })
 */
export async function uploadClipsVideo({
  filePath,
  coverPath,
  bytes,
  coverBytes,
  nowMs,
  fetchImpl,
  configPath,
  env,
  readFileImpl = readFile,
  execFileImpl = execFileAsync,
  probeVideo,
} = {}) {
  const opts = { fetchImpl, configPath, env }
  const payload = bytes ?? (await readVideoBytes(filePath, readFileImpl))
  const size = probeVideo ? await probeVideo(payload) : probeMp4(payload)
  const cover = await resolveCoverBytes({
    coverPath,
    coverBytes,
    filePath,
    readFileImpl,
    execFileImpl,
  })
  const coverSize = imageDimensions(cover)
  const uploadId = String(nowMs ?? Date.now())
  const url = `${IG_ORIGIN}/`
  try {
    const session = await loadIgPage(url, opts)
    await ruploadClipsVideo({ uploadId, payload, size, session, opts })
    const id = await ruploadClipsCover({
      uploadId,
      cover,
      coverMime: coverSize.mime,
      coverSize,
      session,
      opts,
    })
    return compactUpload({
      uploadId: id,
      status: 'ok',
      width: size.width,
      height: size.height,
      mime: 'video/mp4',
      durationMs: size.durationMs,
    })
  } catch (error) {
    wrapNetwork(error, url)
  }
}
