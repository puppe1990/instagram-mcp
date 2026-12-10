const JPEG_SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc9, 0xca, 0xcb])

function asBytes(input) {
  if (input instanceof Uint8Array) return input
  if (Buffer.isBuffer(input)) return input
  return new Uint8Array(input || [])
}

function pngDimensions(bytes) {
  if (bytes.length < 24) return null
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
    return null
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return {
    width: view.getUint32(16),
    height: view.getUint32(20),
    mime: 'image/png',
  }
}

function jpegMarkerLength(bytes, index) {
  return (bytes[index + 2] << 8) | bytes[index + 3]
}

function jpegSofDimensions(bytes, index) {
  return {
    width: (bytes[index + 7] << 8) | bytes[index + 8],
    height: (bytes[index + 5] << 8) | bytes[index + 6],
    mime: 'image/jpeg',
  }
}

function jpegAdvanceIndex(bytes, index, marker) {
  const standalone = marker === 0xd8 || marker === 0xd9 || marker === 0x01
  const rst = marker >= 0xd0 && marker <= 0xd7
  if (standalone || rst) return index + 2
  const length = jpegMarkerLength(bytes, index)
  if (length < 2) return -1
  return index + 2 + length
}

function jpegDimensions(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  let index = 2
  while (index < bytes.length - 8) {
    if (bytes[index] !== 0xff) {
      index += 1
      continue
    }
    const marker = bytes[index + 1]
    if (JPEG_SOF.has(marker)) return jpegSofDimensions(bytes, index)
    index = jpegAdvanceIndex(bytes, index, marker)
    if (index < 0) break
  }
  return null
}

/** Width/height from jpeg or png magic. Throws on other bytes.
 * @example imageDimensions(pngBytes)
 */
export function imageDimensions(input) {
  const bytes = asBytes(input)
  const png = pngDimensions(bytes)
  if (png) return png
  const jpeg = jpegDimensions(bytes)
  if (jpeg) return jpeg
  throw new Error('formato de imagem inválido: (esperado jpeg ou png)')
}
