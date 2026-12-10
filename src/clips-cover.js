import { execFile } from 'node:child_process'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export const COVER_WIDTH = 1080
export const COVER_HEIGHT = 1920
const COVER_FILTER = `scale=${COVER_WIDTH}:${COVER_HEIGHT}:force_original_aspect_ratio=decrease,pad=${COVER_WIDTH}:${COVER_HEIGHT}:(ow-iw)/2:(oh-ih)/2`

const COVER_REQUIRED = 'capa do reel é obrigatória (jpeg) ou instale ffmpeg'

async function readCoverFile(filePath, readFileImpl) {
  const path = String(filePath ?? '').trim()
  try {
    return await readFileImpl(path)
  } catch {
    throw new Error(`capa não encontrada: ${path}`)
  }
}

function ffmpegCoverArgs(filePath, out) {
  return [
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
  ]
}

async function extractCoverJpeg(filePath, execFileImpl) {
  const dir = await mkdtemp(join(tmpdir(), 'ig-mcp-cover-'))
  const out = join(dir, 'cover.jpg')
  try {
    await execFileImpl('ffmpeg', ffmpegCoverArgs(filePath, out))
    return await readFile(out)
  } catch {
    throw new Error(COVER_REQUIRED)
  }
}

/** Jpeg cover bytes: given buffer, local path, or first frame via ffmpeg 1080×1920 yuvj420p.
 * Polariz 2026-12-10: cover rupload uses the jpeg dimensions, not the video size.
 * @example await resolveCoverBytes({ coverPath, filePath, readFileImpl, execFileImpl })
 */
export async function resolveCoverBytes({
  coverPath,
  coverBytes,
  filePath,
  readFileImpl,
  execFileImpl = execFileAsync,
}) {
  if (coverBytes) return coverBytes
  if (coverPath) return readCoverFile(coverPath, readFileImpl)
  if (!filePath) throw new Error(COVER_REQUIRED)
  return extractCoverJpeg(filePath, execFileImpl)
}
