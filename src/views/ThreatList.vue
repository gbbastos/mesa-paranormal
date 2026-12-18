<script setup>
import { computed, ref } from 'vue'
import { useAuth } from '../composables/useAuth.js'
import { useList } from '../composables/useLive.js'
import { ELEMENTS, ELEMENT_COLORS } from '../game/rules.js'
import CreatureCard from '../components/CreatureCard.vue'
import ModalBox from '../components/ModalBox.vue'
import { useCompendium } from '../composables/useCompendium.js'

const { user } = useAuth()
const pub = useList(() => ({ col: 'homebrew', where: [['type', '==', 'creature'], ['public', '==', true]] }))
const mine = useList(() => ({ col: 'homebrew', where: [['type', '==', 'creature'], ['uid', '==', user.value.uid]] }))
const compendium = useCompendium()
const q = ref('')
const element = ref('')
const maxVd = ref('')
const all = computed(() => {
  const m = new Map(); [...mine.data.value, ...pub.data.value, ...compendium.byType('creature')].forEach((c) => m.set(c.id, c))
  return [...m.values()]
    .filter((c) => c.name.toLowerCase().includes(q.value.toLowerCase()))
    .filter((c) => !element.value || c.data?.element === element.value)
    .filter((c) => maxVd.value === '' || (Number(c.data?.vd) || 0) <= Number(maxVd.value))
    .sort((a, b) => (Number(a.data?.vd) || 0) - (Number(b.data?.vd) || 0) || a.name.localeCompare(b.name))
})
const open = ref(null)
</script>

<template>
  <div class="row between">
    <h1>Ameaças</h1>
    <router-link class="btn primary" to="/homebrew/novo/creature">+ Nova ameaça</router-link>
  </div>
  <p class="muted small">Catálogo do grupo: as do Compêndio (livro), as suas e as que outras pessoas marcaram como públicas. Para trazer as do site antigo, use <router-link to="/importar">Importar</router-link>.</p>
  <div class="row" style="margin-bottom:1rem">
    <input v-model="q" placeholder="Buscar" style="width:220px" aria-label="Buscar ameaça" />
    <select v-model="element" style="width:auto" aria-label="Elemento"><option value="">Todos os elementos</option><option v-for="e in ELEMENTS" :key="e">{{ e }}</option></select>
    <label class="inline">VD até <input v-model="maxVd" type="number" style="width:5rem" /></label>
  </div>
  <p v-if="!all.length" class="muted">Nenhuma ameaça encontrada.</p>
  <div class="grid cards">
    <button v-for="c in all" :key="c.id" class="card" style="text-align:left;cursor:pointer;font:inherit" @click="open = c">
      <div class="cover" :style="c.data?.imageUrl ? { backgroundImage: `url(${$img(c.data.imageUrl)})` } : {}">{{ c.data?.imageUrl ? '' : '☠' }}</div>
      <div class="body">
        <h3>{{ c.name }}</h3>
        <div class="small muted"><span :style="{ color: ELEMENT_COLORS[c.data?.element] }">{{ c.data?.element || 'Sem elemento' }}</span> · VD {{ c.data?.vd ?? '?' }} · PV {{ c.data?.pv ?? '?' }}</div>
        <div class="small muted">por {{ c.authorName }}</div>
      </div>
    </button>
  </div>
  <ModalBox v-if="open" :title="open.name" @close="open = null">
    <CreatureCard :creature="open" />
    <div v-if="!open.compendium" class="row end" style="margin-top:1rem"><router-link class="btn" :to="`/homebrew/${open.id}`">{{ open.uid === user.uid ? 'Editar' : 'Ver / copiar' }}</router-link></div>
  </ModalBox>
</template>
