// Imagens guardadas no Firestore aparecem como "img:<id>". Este helper troca pelo
// conteúdo (data URL), buscando uma vez e guardando em cache.
import { reactive } from 'vue'
import { backend } from '../backend/index.js'

const cache = reactive({})
const pending = new Set()

export function imgSrc(v) {
  if (!v || typeof v !== 'string' || !v.startsWith('img:')) return v || ''
  const id = v.slice(4)
  if (cache[id] !== undefined) return cache[id]
  if (!pending.has(id)) {
    pending.add(id)
    backend.get(`images/${id}`)
      .then((d) => { cache[id] = d?.data || '' })
      .catch(() => { cache[id] = '' })
  }
  return ''
}
