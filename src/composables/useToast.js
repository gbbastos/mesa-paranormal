import { reactive } from 'vue'

export const toasts = reactive([])
let n = 0

export function toast(msg, opts = {}) {
  const t = { id: ++n, type: 'info', timeout: 4000, ...opts, ...(typeof msg === 'string' ? { text: msg } : msg) }
  toasts.push(t)
  setTimeout(() => {
    const i = toasts.findIndex((x) => x.id === t.id)
    if (i >= 0) toasts.splice(i, 1)
  }, t.timeout)
}
export const toastError = (e) => toast({ type: 'error', text: e?.message || String(e), timeout: 6000 })
