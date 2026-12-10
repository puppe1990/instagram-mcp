function asBytes(input) {
  if (input instanceof Uint8Array) return input
  if (Buffer.isBuffer(input)) return input
  return new Uint8Array(input || [])
}

/** Throws unless the buffer starts with an ISO BMFF ftyp box.
 * @example assertMp4(mp4Bytes)
 */
export function assertMp4(input) {
  const bytes = asBytes(input)
  if (bytes.length < 8) {
    throw new Error('formato de vídeo inválido: (esperado mp4)')
  }
  const brand = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7])
  if (brand !== 'ftyp') {
    throw new Error('formato de vídeo inválido: (esperado mp4)')
  }
}

function boxType(bytes, offset) {
  return String.fromCharCode(
    bytes[offset + 4],
    bytes[offset + 5],
    bytes[offset + 6],
    bytes[offset + 7],
  )
}

function boxHeader(view, offset, end) {
  let size = view.getUint32(offset)
  let header = 8
  if (size === 1) {
    if (offset + 16 > end) return null
    size = Number(view.getBigUint64(offset + 8))
    header = 16
  } else if (size === 0) {
    size = end - offset
  }
  if (size < header || offset + size > end) return null
  return { size, header }
}

function walkBoxes(bytes, start, end, onBox) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = start
  while (offset + 8 <= end) {
    const header = boxHeader(view, offset, end)
    if (!header) break
    onBox({
      type: boxType(bytes, offset),
      payloadStart: offset + header.header,
      payloadEnd: offset + header.size,
    })
    offset += header.size
  }
}

function readTkhd(bytes, box, size) {
  const version = bytes[box.payloadStart]
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const base = box.payloadStart + (version === 1 ? 88 : 76)
  if (base + 8 > box.payloadEnd) return
  const width = view.getUint32(base) >>> 16
  const height = view.getUint32(base + 4) >>> 16
  if (width && height) {
    size.width = width
    size.height = height
  }
}

function readMdhd(bytes, box, size) {
  const version = bytes[box.payloadStart]
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const scaleAt = box.payloadStart + (version === 1 ? 20 : 12)
  if (scaleAt + 8 > box.payloadEnd) return
  size.timescale = view.getUint32(scaleAt)
  size.duration =
    version === 1 ? Number(view.getBigUint64(scaleAt + 4)) : view.getUint32(scaleAt + 4)
}

function probedMp4(size) {
  if (!size.width || !size.height) {
    throw new Error('vídeo sem largura/altura (esperado mp4 com pista de vídeo)')
  }
  if (!size.timescale || size.duration == null) {
    throw new Error('vídeo sem duração (esperado mp4 com mdhd)')
  }
  return {
    width: size.width,
    height: size.height,
    durationMs: Math.round((size.duration / size.timescale) * 1000),
    mime: 'video/mp4',
  }
}

/** Width, height and duration from moov/tkhd + mdhd.
 * @example probeMp4(mp4Bytes)
 */
export function probeMp4(input) {
  const bytes = asBytes(input)
  assertMp4(bytes)
  const size = { width: null, height: null, timescale: null, duration: null }
  function visit(box) {
    if (box.type === 'moov' || box.type === 'trak' || box.type === 'mdia') {
      walkBoxes(bytes, box.payloadStart, box.payloadEnd, visit)
      return
    }
    if (box.type === 'tkhd') readTkhd(bytes, box, size)
    if (box.type === 'mdhd') readMdhd(bytes, box, size)
  }
  walkBoxes(bytes, 0, bytes.length, visit)
  return probedMp4(size)
}
