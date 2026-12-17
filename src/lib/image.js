import { backend } from '../backend/index.js'

// Um documento do Firestore aceita até 1 MiB; ficamos bem abaixo disso.
const MAX_BYTES = 700 * 1024

function toDataUrl(bmp, size, quality) {
  const scale = Math.min(1, size / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bmp.width * scale))
  canvas.height = Math.max(1, Math.round(bmp.height * scale))
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/webp', quality)
}

// Redimensiona e comprime no navegador (WebP) até caber no limite.
export async function compressImage(file, maxSize = 512) {
  const bmp = await createImageBitmap(file)
  let size = maxSize
  let quality = 0.82
  let url = toDataUrl(bmp, size, quality)
  while (url.length > MAX_BYTES && size > 200) {
    if (quality > 0.55) quality -= 0.1
    else size = Math.round(size * 0.8)
    url = toDataUrl(bmp, size, quality)
  }
  if (url.length > MAX_BYTES) throw new Error('Imagem grande demais, mesmo comprimida.')
  return url
}

// Retratos e tokens: 512 px. Mapas da mesa virtual: até 1600 px.
export async function uploadImage(file, { maxSize = 512 } = {}) {
  if (!file.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.')
  return backend.upload(await compressImage(file, maxSize))
}
