<script setup>
import { computed, ref } from 'vue'
import { useAuth } from '../composables/useAuth.js'
import { useList } from '../composables/useLive.js'
import { backend } from '../backend/index.js'
import { CLASSES, computeStats } from '../game/rules.js'
import { toast, toastError } from '../composables/useToast.js'

const { user } = useAuth()
const { data, loading } = useList(() => ({ col: 'characters', where: [['uid', '==', user.value.uid]] }))
const search = ref('')
const list = computed(() => data.value
  .filter((c) => (c.name || '').toLowerCase().includes(search.value.toLowerCase()))
  .sort((a, b) => (a.name || '').localeCompare(b.name || '')))

async function duplicate(c) {
  try {
    const { id, ...rest } = c
    await backend.create('characters', { ...rest, name: `${c.name} (cópia)`, campaignId: null, createdAt: backend.now(), updatedAt: backend.now() })
    toast('Ficha duplicada.')
  } catch (e) { toastError(e) }
}
async function remove(c) {
  if (!confirm(`Apagar a ficha "${c.name}"? Isso não pode ser desfeito.`)) return
  try { await backend.remove(`characters/${c.id}`); toast('Ficha apagada.') } catch (e) { toastError(e) }
}
function exportJson(c) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(c, null, 2)], { type: 'application/json' }))
  a.download = `${(c.name || 'agente').replace(/[^\w-]+/g, '_')}.json`
  a.click()
}
</script>

<template>
  <div class="row between">
    <h1>Seus agentes</h1>
    <div class="row">
      <input v-model="search" placeholder="Buscar" style="width:200px" aria-label="Buscar agente" />
      <router-link to="/agentes/novo" class="btn primary">+ Novo agente</router-link>
    </div>
  </div>
  <p v-if="loading" class="muted">Carregando…</p>
  <p v-else-if="!list.length" class="muted">Nenhum agente ainda. Crie um ou importe do site antigo em <router-link to="/importar">Importar</router-link>.</p>
  <div class="grid cards">
    <div v-for="c in list" :key="c.id" class="card">
      <router-link :to="`/agente/${c.id}`" class="cover" :style="c.imageUrl ? { backgroundImage: `url(${$img(c.imageUrl)})` } : {}">{{ c.imageUrl ? '' : '◈' }}</router-link>
      <div class="body">
        <h3><router-link :to="`/agente/${c.id}`" style="color:var(--text)">{{ c.name || 'Sem nome' }}</router-link></h3>
        <div class="small muted">{{ CLASSES[c.className]?.label || c.className }} · NEX {{ c.nex }}% · {{ c.origin || 'sem origem' }}</div>
        <div class="small">PV {{ c.stats?.pv?.current }}/{{ computeStats(c).pv }}</div>
        <div class="row" style="margin-top:.5rem;gap:.3rem">
          <button class="btn small" @click="duplicate(c)">Duplicar</button>
          <button class="btn small" @click="exportJson(c)">Exportar</button>
          <button class="btn small danger" @click="remove(c)">Apagar</button>
        </div>
      </div>
    </div>
  </div>
</template>
