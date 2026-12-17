<script setup>
// Overlay para OBS (Fonte de Navegador). Fundo transparente, atualiza ao vivo.
import { computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { useDoc } from '../composables/useLive.js'
import { computeStats, normalizeSheet, CLASSES } from '../game/rules.js'

const route = useRoute()
const stat = route.params.stat || ''
const { data, loading } = useDoc(`characters/${route.params.id}`)
const s = computed(() => (data.value ? normalizeSheet(data.value) : null))
const c = computed(() => (s.value ? computeStats(s.value) : null))
const COLORS = { pv: 'var(--pv)', pe: 'var(--pe)', san: 'var(--san)', pd: 'var(--pd)' }
const bars = computed(() => {
  if (!s.value) return []
  const keys = stat ? [stat] : s.value.useDetermination ? ['pv', 'pd'] : ['pv', 'pe', 'san']
  return keys.map((k) => ({ k, cur: s.value.stats[k]?.current ?? 0, max: c.value[k], pct: c.value[k] > 0 ? Math.max(0, Math.min(100, (s.value.stats[k]?.current / c.value[k]) * 100)) : 0 }))
})
let prev
onMounted(() => { prev = document.body.style.background; document.body.style.background = 'transparent' })
onUnmounted(() => { document.body.style.background = prev })
</script>

<template>
  <div v-if="!loading && !s" class="ov err">Ficha não encontrada ou overlay desativado na ficha.</div>
  <div v-else-if="s" class="ov" :class="{ single: stat }">
    <div v-if="!stat" class="card">
      <div class="pic" :style="s.imageUrl ? { backgroundImage: `url(${$img(s.imageUrl)})` } : {}"></div>
      <div class="info">
        <div class="name">{{ s.name }}</div>
        <div class="sub">{{ CLASSES[s.className]?.label }} · NEX {{ s.nex }}%</div>
        <div v-for="b in bars" :key="b.k" class="bar">
          <div class="fill" :style="{ width: b.pct + '%', background: COLORS[b.k] }"></div>
          <span>{{ b.k.toUpperCase() }} {{ b.cur }}/{{ b.max }}</span>
        </div>
        <div v-if="s.conditions?.length" class="conds">{{ s.conditions.join(' · ') }}</div>
      </div>
    </div>
    <div v-else v-for="b in bars" :key="b.k" class="bar big">
      <div class="fill" :style="{ width: b.pct + '%', background: COLORS[b.k] }"></div>
      <span>{{ b.k.toUpperCase() }} {{ b.cur }}/{{ b.max }}</span>
    </div>
  </div>
</template>

<style scoped>
.ov { padding: 10px; font-family: system-ui, sans-serif; color: #fff; text-shadow: 0 1px 3px #000; }
.err { color: #fbb; }
.card { display: flex; gap: 14px; align-items: center; background: #0d0b12cc; border: 2px solid #b98cff88; border-radius: 16px; padding: 12px; width: 460px; }
.pic { width: 110px; height: 110px; border-radius: 12px; background: #222 center/cover no-repeat; flex-shrink: 0; }
.info { flex: 1; display: flex; flex-direction: column; gap: 6px; }
.name { font-size: 1.5rem; font-weight: 800; }
.sub { font-size: .9rem; opacity: .85; }
.bar { position: relative; height: 22px; background: #000a; border-radius: 6px; overflow: hidden; }
.bar.big { height: 44px; width: 420px; border-radius: 10px; }
.bar.big span { font-size: 1.3rem; }
.fill { height: 100%; transition: width .5s ease; }
.bar span { position: absolute; inset: 0; display: grid; place-items: center; font-weight: 700; font-size: .9rem; }
.conds { font-size: .8rem; opacity: .9; }
</style>
