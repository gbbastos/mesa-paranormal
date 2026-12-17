import { ref, watch, onUnmounted, unref } from 'vue'
import { backend } from '../backend/index.js'

// Documento em tempo real. `pathRef` pode ser texto, ref ou função (reativa).
export function useDoc(pathRef) {
  const data = ref(null)
  const loading = ref(true)
  const error = ref(null)
  let stop = null
  const src = typeof pathRef === 'function' ? pathRef : () => unref(pathRef)
  watch(src, (path) => {
    stop?.(); stop = null
    data.value = null; loading.value = !!path; error.value = null
    if (!path) return
    stop = backend.watch(path, (v) => { data.value = v; loading.value = false }, (e) => (error.value = e))
  }, { immediate: true })
  onUnmounted(() => stop?.())
  return { data, loading, error }
}

// Lista em tempo real. `specFn` devolve { col, where, orderBy, limit } ou null.
export function useList(specFn) {
  const data = ref([])
  const loading = ref(true)
  let stop = null
  watch(() => JSON.stringify(specFn()), (s) => {
    stop?.(); stop = null
    const spec = JSON.parse(s)
    if (!spec) { data.value = []; loading.value = false; return }
    loading.value = true
    const { col, ...q } = spec
    stop = backend.watchList(col, q, (v) => { data.value = v; loading.value = false })
  }, { immediate: true })
  onUnmounted(() => stop?.())
  return { data, loading }
}
