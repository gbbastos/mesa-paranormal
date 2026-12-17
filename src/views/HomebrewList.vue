<script setup>
import { computed, ref } from 'vue'
import { useAuth } from '../composables/useAuth.js'
import { useList } from '../composables/useLive.js'
import { backend } from '../backend/index.js'
import { HB_TYPES } from '../lib/homebrew.js'
import { toast, toastError } from '../composables/useToast.js'

const { user } = useAuth()
const type = ref('ritual')
const scope = ref('mine')
const mine = useList(() => ({ col: 'homebrew', where: [['uid', '==', user.value.uid]] }))
const pub = useList(() => ({ col: 'homebrew', where: [['public', '==', true]] }))
const q = ref('')
const items = computed(() => (scope.value === 'mine' ? mine.data.value : pub.data.value.filter((h) => h.uid !== user.value.uid))
  .filter((h) => h.type === type.value && h.name.toLowerCase().includes(q.value.toLowerCase()))
  .sort((a, b) => a.name.localeCompare(b.name)))

async function copy(h) {
  try {
    await backend.create('homebrew', { uid: user.value.uid, authorName: user.value.displayName, type: h.type, name: h.name, data: h.data, public: false, copiedFrom: h.id, createdAt: backend.now() })
    toast(`"${h.name}" copiado para os seus homebrews.`)
  } catch (e) { toastError(e) }
}
async function remove(h) {
  if (!confirm(`Apagar "${h.name}"?`)) return
  try { await backend.remove(`homebrew/${h.id}`) } catch (e) { toastError(e) }
}
</script>

<template>
  <div class="row between">
    <h1>Homebrew</h1>
    <router-link class="btn primary" :to="`/homebrew/novo/${type}`">+ Novo: {{ HB_TYPES[type].one }}</router-link>
  </div>
  <nav class="tabs">
    <button v-for="(t, k) in HB_TYPES" :key="k" :class="{ active: type === k }" @click="type = k">{{ t.label }}</button>
  </nav>
  <div class="row" style="margin-bottom:1rem">
    <label class="inline"><input type="radio" value="mine" v-model="scope" /> Meus</label>
    <label class="inline"><input type="radio" value="public" v-model="scope" /> Do grupo (públicos)</label>
    <input v-model="q" placeholder="Buscar" style="width:220px;margin-left:auto" aria-label="Buscar homebrew" />
  </div>
  <p v-if="!items.length" class="muted">Nada aqui.</p>
  <div class="panel" v-if="items.length">
    <div v-for="h in items" :key="h.id" class="row between item">
      <div>
        <router-link :to="`/homebrew/${h.id}`"><strong>{{ h.name }}</strong></router-link>
        <span class="small muted"> · {{ scope === 'mine' ? (h.public ? 'público' : 'privado') : `por ${h.authorName}` }}</span>
      </div>
      <div class="row" style="gap:.3rem">
        <button v-if="scope === 'public'" class="btn small" @click="copy(h)">Copiar para mim</button>
        <button v-else class="btn small danger" @click="remove(h)">Apagar</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.item { padding: .45rem 0; border-bottom: 1px solid var(--line); }
.item:last-child { border: 0; }
</style>
