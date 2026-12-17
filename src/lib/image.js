import { backend } from '../backend/index.js'

// Redimensiona e comprime a imagem no navegador (WebP) antes de enviar.
export async function compressImage(file, maxSize = 1024, quality = 0.82) {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, maxSize / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height)
  return await new Promise((res) => canvas.toBlob(res, 'image/webp', quality))
}

export async function uploadImage(file, { maxSize = 1024 } = {}) {
  if (!file.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.')
  // No modo demonstração a imagem fica no navegador; usa um tamanho menor.
  const size = backend.mode === 'local' ? Math.min(maxSize, 512) : maxSize
  const blob = await compressImage(file, size)
  if (blob.size > 5 * 1024 * 1024) throw new Error('Imagem muito grande mesmo depois de comprimir.')
  return backend.upload(blob)
}
