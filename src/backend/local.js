// Backend de demonstração: guarda tudo no localStorage deste navegador.
// Serve para testar o app sem configurar o Firebase. Abas abertas no mesmo
// navegador se atualizam em tempo real (BroadcastChannel), mas os dados NÃO
// são compartilhados com outras pessoas.
const DB_KEY = 'mp-local-db'
const USER_KEY = 'mp-local-user'

function readAll() {
  try { return JSON.parse(localStorage.getItem(DB_KEY) || '{}') } catch { return {} }
}
function writeAll(all) {
  localStorage.setItem(DB_KEY, JSON.stringify(all))
}
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))
const OP = '__mpOp'
// Aplica os marcadores especiais (arrayUnion etc.) sobre o valor anterior.
function resolveOp(prev, v) {
  if (!v || typeof v !== 'object' || !v[OP]) return clone(v)
  const arr = Array.isArray(prev) ? prev.slice() : []
  if (v[OP] === 'union') { v.values.forEach((x) => { if (!arr.some((y) => JSON.stringify(y) === JSON.stringify(x))) arr.push(x) }); return arr }
  if (v[OP] === 'remove') return arr.filter((y) => !v.values.some((x) => JSON.stringify(x) === JSON.stringify(y)))
  if (v[OP] === 'delete') return undefined
  return clone(v)
}
const randomId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 20)

function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj)
}
function setPath(obj, path, value) {
  const keys = path.split('.')
  let o = obj
  keys.slice(0, -1).forEach((k) => { if (typeof o[k] !== 'object' || o[k] === null) o[k] = {}; o = o[k] })
  const k = keys.at(-1)
  const v = resolveOp(o[k], value)
  if (v === undefined) delete o[k]; else o[k] = v
}
function deepMerge(target, src) {
  for (const [k, v] of Object.entries(src)) {
    if (v && typeof v === 'object' && !v[OP] && !Array.isArray(v) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) {
      deepMerge(target[k], v)
    } else { const r = resolveOp(target[k], v); if (r === undefined) delete target[k]; else target[k] = r }
  }
  return target
}

export function matches(data, [field, op, value]) {
  const v = getPath(data, field)
  switch (op) {
    case '==': return v === value
    case '!=': return v !== value
    case 'array-contains': return Array.isArray(v) && v.includes(value)
    case 'in': return value.includes(v)
    case '<': return v < value
    case '<=': return v <= value
    case '>': return v > value
    case '>=': return v >= value
    default: throw new Error('Operador não suportado: ' + op)
  }
}

export function runQuery(all, colPath, spec = {}) {
  const depth = colPath.split('/').length + 1
  let rows = Object.entries(all)
    .filter(([p]) => p.startsWith(colPath + '/') && p.split('/').length === depth)
    .map(([p, d]) => ({ id: p.split('/').pop(), ...clone(d) }))
  for (const w of spec.where || []) rows = rows.filter((r) => matches(r, w))
  if (spec.orderBy) {
    const [f, dir] = spec.orderBy
    rows.sort((a, b) => {
      const x = getPath(a, f), y = getPath(b, f)
      const c = x < y ? -1 : x > y ? 1 : 0
      return dir === 'desc' ? -c : c
    })
  }
  if (spec.limit) rows = rows.slice(0, spec.limit)
  return rows
}

export function createLocalBackend() {
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('mp-local') : null
  const listeners = new Set()
  const userListeners = new Set()

  const notify = () => listeners.forEach((l) => l())
  channel?.addEventListener('message', (e) => {
    if (e.data === 'db') notify()
    if (e.data === 'user') userListeners.forEach((cb) => cb(currentUser()))
  })
  const changed = () => { notify(); channel?.postMessage('db') }

  function currentUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null') } catch { return null }
  }

  const api = {
    mode: 'local',
    now: () => Date.now(),
    arrayUnion: (...values) => ({ [OP]: 'union', values }),
    arrayRemove: (...values) => ({ [OP]: 'remove', values }),
    deleteField: () => ({ [OP]: 'delete' }),

    onUser(cb) {
      userListeners.add(cb)
      queueMicrotask(() => cb(currentUser()))
      return () => userListeners.delete(cb)
    },
    async signIn(name = 'Agente') {
      // Reaproveita o mesmo usuário se o nome já existir neste navegador.
      const all = readAll()
      const existing = Object.entries(all).find(([p, d]) => p.startsWith('users/') && p.split('/').length === 2 && d.displayName === name)
      const user = { uid: existing ? existing[0].split('/')[1] : 'local-' + randomId(), displayName: name, photoURL: '', email: '' }
      localStorage.setItem(USER_KEY, JSON.stringify(user))
      userListeners.forEach((cb) => cb(user))
      channel?.postMessage('user')
    },
    async signOut() {
      localStorage.removeItem(USER_KEY)
      userListeners.forEach((cb) => cb(null))
      channel?.postMessage('user')
    },

    async get(path) {
      const d = readAll()[path]
      return d ? { id: path.split('/').pop(), ...clone(d) } : null
    },
    async list(colPath, spec) {
      return runQuery(readAll(), colPath, spec)
    },
    watch(path, cb) {
      let last
      const fire = async () => {
        const v = await api.get(path)
        const s = JSON.stringify(v)
        if (s !== last) { last = s; cb(v) }
      }
      listeners.add(fire); fire()
      return () => listeners.delete(fire)
    },
    watchList(colPath, spec, cb) {
      let last
      const fire = () => {
        const v = runQuery(readAll(), colPath, spec)
        const s = JSON.stringify(v)
        if (s !== last) { last = s; cb(v) }
      }
      listeners.add(fire); fire()
      return () => listeners.delete(fire)
    },
    async create(colPath, data) {
      const id = randomId()
      const all = readAll(); all[`${colPath}/${id}`] = deepMerge({}, data); writeAll(all); changed()
      return id
    },
    async set(path, data, merge = false) {
      const all = readAll()
      all[path] = merge && all[path] ? deepMerge(all[path], data) : deepMerge({}, data)
      writeAll(all); changed()
    },
    async update(path, patch) {
      const all = readAll()
      if (!all[path]) throw new Error('Documento não existe: ' + path)
      for (const [k, v] of Object.entries(patch)) setPath(all[path], k, v)
      writeAll(all); changed()
    },
    async remove(path) {
      const all = readAll(); delete all[path]; writeAll(all); changed()
    },
    async removeMany(paths) {
      const all = readAll(); paths.forEach((p) => delete all[p]); writeAll(all); changed()
    },
    async upload(blob) {
      // No modo demonstração a imagem vira um data URL (já vem comprimida).
      return await new Promise((res, rej) => {
        const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob)
      })
    },
  }
  return api
}
