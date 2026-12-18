// Compêndio do grupo: conteúdo do livro importado pelo script scripts/importar-compendio.sh.
// Fica no Firestore e só quem está no grupo (até 10 pessoas) consegue ler.
// Carrega uma vez por sessão e é compartilhado entre as páginas.
import { ref, computed, watch } from 'vue'
import { backend } from '../backend/index.js'
import { useAuth } from './useAuth.js'

export const GROUP_LIMIT = 10
export const CP_TYPES = {
  ritual: { label: 'Rituais', one: 'Ritual' },
  creature: { label: 'Ameaças', one: 'Ameaça' },
  ability: { label: 'Habilidades e poderes', one: 'Habilidade' },
  item: { label: 'Itens e armas', one: 'Item' },
  origin: { label: 'Origens', one: 'Origem' },
  class: { label: 'Classes', one: 'Classe' },
  skill: { label: 'Perícias', one: 'Perícia' },
}

const items = ref([])
const group = ref(null)
const status = ref('idle') // idle | loading | ready | error
const error = ref(null)
let loadedFor = null
let pending = null

const slug = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function parseCompendiumDocs(docs) {
  const out = []
  const seen = new Set()
  const sorted = [...docs].sort((a, b) => String(a.id).localeCompare(String(b.id), undefined, { numeric: true }))
  for (const d of sorted) {
    let list = []
    try { list = JSON.parse(d.json || '[]') } catch { list = [] }
    for (const it of list) {
      const type = it.type || d.type
      let id = `cp-${type}-${slug(it.name)}`
      for (let n = 2; seen.has(id); n++) id = `cp-${type}-${slug(it.name)}-${n}`
      seen.add(id)
      out.push({ ...it, type, id, compendium: true, authorName: 'Livro' })
    }
  }
  return out
}

async function load(uid) {
  status.value = 'loading'
  error.value = null
  try {
    const g = await backend.get('config/group')
    group.value = g
    const allowed = !!g && ([...(g.members || []), ...(g.admins || [])]).includes(uid)
    items.value = allowed ? parseCompendiumDocs(await backend.list('compendium', {})) : []
    status.value = 'ready'
  } catch (e) {
    console.error('compêndio', e)
    error.value = e
    items.value = []
    status.value = 'error'
  }
}

export function useCompendium() {
  const { user } = useAuth()
  watch(() => user.value?.uid, (uid) => {
    if (!uid) { items.value = []; group.value = null; loadedFor = null; status.value = 'idle'; return }
    if (loadedFor === uid) return
    loadedFor = uid
    pending = load(uid)
  }, { immediate: true })

  const isAdmin = computed(() => !!user.value && !!group.value?.admins?.includes(user.value.uid))
  const allowed = computed(() => !!user.value && !!group.value && [...(group.value.members || []), ...(group.value.admins || [])].includes(user.value.uid))
  const byType = (type) => items.value.filter((i) => i.type === type)
  const find = (id) => items.value.find((i) => i.id === id)

  async function reload() {
    if (!user.value) return
    loadedFor = user.value.uid
    pending = load(user.value.uid)
    await pending
  }
  async function setMembers(members) {
    await backend.update('config/group', { members })
    group.value = { ...group.value, members }
  }

  return { items, group, status, error, allowed, isAdmin, byType, find, reload, setMembers, ready: () => pending }
}
