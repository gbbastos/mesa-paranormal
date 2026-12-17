// Edição de um documento com salvamento automático, gravando só os campos alterados.
import { ref, watch, onUnmounted } from 'vue'
import { backend } from '../backend/index.js'
import { toastError } from './useToast.js'

// Campos cujo conteúdo é gravado subcampo a subcampo (ex.: stats.pv).
const NESTED = new Set(['stats', 'skills', 'attributes', 'description', 'customClass'])
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const clone = (v) => JSON.parse(JSON.stringify(v ?? null))

export function diffPatch(saved, local) {
  const patch = {}
  for (const k of Object.keys(local)) {
    if (k === 'id' || same(saved?.[k], local[k])) continue
    if (NESTED.has(k) && saved?.[k] && typeof local[k] === 'object' && !Array.isArray(local[k])) {
      for (const sk of Object.keys(local[k])) {
        if (!same(saved[k][sk], local[k][sk])) patch[`${k}.${sk}`] = local[k][sk]
      }
    } else patch[k] = local[k]
  }
  return patch
}

export function useEditableDoc(path, { delay = 500, normalize = (x) => x } = {}) {
  const local = ref(null)
  const loading = ref(true)
  const missing = ref(false)
  const saving = ref(false)
  let saved = null
  let dirty = false
  let timer = null

  const stop = backend.watch(path, (remote) => {
    loading.value = false
    missing.value = !remote
    if (!remote) { local.value = null; return }
    if (dirty || saving.value) return // edição local pendente; o próximo snapshot traz o estado salvo
    saved = clone(normalize(remote))
    local.value = clone(saved)
  })

  async function flush() {
    clearTimeout(timer)
    if (!dirty || !local.value) return
    const toSave = clone(local.value)
    const patch = diffPatch(saved, toSave)
    dirty = false
    if (!Object.keys(patch).length) return
    saving.value = true
    try {
      patch.updatedAt = backend.now()
      await backend.update(path, patch)
      saved = toSave
    } catch (e) { toastError(e) } finally { saving.value = false }
    // Algo mudou enquanto gravava: grava de novo.
    if (local.value && !same(local.value, saved)) { dirty = true; timer = setTimeout(flush, delay) }
  }

  watch(local, () => {
    if (!local.value || same(local.value, saved)) return
    dirty = true
    if (saving.value) return // flush agenda a próxima gravação ao terminar
    clearTimeout(timer)
    timer = setTimeout(flush, delay)
  }, { deep: true })

  onUnmounted(() => { flush(); stop() })
  return { local, loading, missing, saving, flush }
}
