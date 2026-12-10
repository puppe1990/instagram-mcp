/** Read a local file or throw with the path in the message.
 * @example await readLocalBytes('/tmp/a.jpg', readFile, { emptyMessage: '...', missingMessage: '...' })
 */
export async function readLocalBytes(filePath, readFileImpl, { emptyMessage, missingMessage }) {
  const path = String(filePath ?? '').trim()
  if (!path) throw new Error(emptyMessage)
  try {
    return await readFileImpl(path)
  } catch {
    throw new Error(`${missingMessage}: ${path}`)
  }
}
