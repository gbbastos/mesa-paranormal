<script setup>
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'
import { useDoc, useList } from '../composables/useLive.js'
import { backend } from '../backend/index.js'
import { computeStats, normalizeSheet, skillBonus, CONDITIONS, uid } from '../game/rules.js'
import { roll, testFormula } from '../game/dice.js'
import { rollAndLog } from '../lib/log.js'
import ModalBox from '../components/ModalBox.vue'
import CreatureCard from '../components/CreatureCard.vue'
import { toast, toastError } from '../composables/useToast.js'
import { useCompendium } from '../composables/useCompendium.js'

const route = useRoute()
const { user } = useAuth()
const { id, combatId } = route.params
const path = `campaigns/${id}/combats/${combatId}`
const { data: camp } = useDoc(`campaigns/${id}`)
const { data: combat, loading } = useDoc(path)
const isGm = computed(() => camp.value?.gmUid === user.value.uid)
const chars = useList(() => (camp.value ? { col: 'characters', where: [['campaignId', '==', id]] } : null))
const sheetById = computed(() => Object.fromEntries(chars.data.value.map((c) => { const s = normalizeSheet(c); return [c.id, { ...s, id: c.id, calc: computeStats(s) }] })))
const creatures = useList(() => ({ col: 'homebrew', where: [['type', '==', 'creature'], ['public', '==', true]] }))
const myCreatures = useList(() => ({ col: 'homebrew', where: [['type', '==', 'creature'], ['uid', '==', user.value.uid]] }))
const compendium = useCompendium()
const allCreatures = computed(() => { const m = new Map(); [...myCreatures.data.value, ...creatures.data.value, ...compendium.byType('creature')].forEach((c) => m.set(c.id, c)); return [...m.values()].sort((a, b) => a.name.localeCompare(b.name)) })

const list = computed(() => (combat.value?.combatants || []).filter((c) => isGm.value || !c.hidden))
const order = computed(() => [...(combat.value?.combatants || [])].sort((a, b) => (b.initiative ?? -99) - (a.initiative ?? -99)))
const current = computed(() => (combat.value?.active ? order.value[combat.value.turn % Math.max(1, order.value.length)] : null))

async function save(combatants, extra = {}) {
  try { await backend.update(path, { combatants, ...extra }) } catch (e) { toastError(e) }
}
const patchC = (cid, patch) => save(combat.value.combatants.map((c) => (c.id === cid ? { ...c, ...patch } : c)))

// --- Montar o encontro
const adding = ref(false)
const qty = ref(1)
const custom = ref({ name: '', pv: 10, defense: 10, initBonus: 0 })
function addAgent(s) {
  if (combat.value.combatants.some((c) => c.refId === s.id)) return toast('Esse agente já está no combate.')
  save([...combat.value.combatants, { id: uid(), kind: 'agent', refId: s.id, name: s.name, imageUrl: s.imageUrl || '', initiative: null, conditions: [] }])
}
function addAllAgents() {
  const add = Object.values(sheetById.value).filter((s) => !combat.value.combatants.some((c) => c.refId === s.id))
    .map((s) => ({ id: uid(), kind: 'agent', refId: s.id, name: s.name, imageUrl: s.imageUrl || '', initiative: null, conditions: [] }))
  save([...combat.value.combatants, ...add])
}
function addCreature(cr) {
  const n = Math.max(1, Math.min(20, Number(qty.value) || 1))
  const same = combat.value.combatants.filter((c) => c.refId === cr.id).length
  const add = Array.from({ length: n }, (_, i) => ({
    id: uid(), kind: 'threat', refId: cr.id, name: n + same > 1 ? `${cr.name} ${same + i + 1}` : cr.name,
    imageUrl: cr.data?.imageUrl || '', pv: Number(cr.data?.pv) || 0, pvMax: Number(cr.data?.pv) || 0,
    defense: Number(cr.data?.defense) || 10, initBonus: Number(cr.data?.initiative) || 0,
    initAttr: Number(cr.data?.attributes?.agi) || 1, initiative: null, conditions: [], hidden: true,
  }))
  save([...combat.value.combatants, ...add])
  toast(`${n}× ${cr.name} adicionado (oculto dos jogadores até você revelar).`)
}
function addCustom() {
  const c = custom.value
  if (!c.name.trim()) return
  save([...combat.value.combatants, { id: uid(), kind: 'custom', name: c.name.trim(), pv: Number(c.pv), pvMax: Number(c.pv), defense: Number(c.defense), initBonus: Number(c.initBonus), initAttr: 1, initiative: null, conditions: [], hidden: false }])
  custom.value = { name: '', pv: 10, defense: 10, initBonus: 0 }
}
function remove(c) { if (confirm(`Remover ${c.name} do combate?`)) save(combat.value.combatants.filter((x) => x.id !== c.id)) }

// --- Iniciativa e turnos
function initFormula(c) {
  if (c.kind === 'agent') {
    const s = sheetById.value[c.refId]
    return s ? testFormula(s.attributes.agi, skillBonus(s, 'iniciativa')) : '1d20'
  }
  return testFormula(c.initAttr ?? 1, c.initBonus || 0)
}
async function rollInit(c) {
  const r = roll(initFormula(c))
  await patchC(c.id, { initiative: r.total })
  if (c.kind === 'agent' || !c.hidden) {
    await rollAndLog({ campaignId: id, formula: r.formula, label: `Iniciativa (${combat.value.name})`, author: c.name, uid: user.value.uid }).catch(() => {})
  }
}
async function rollAllInit(onlyMissing) {
  const list = combat.value.combatants.map((c) => (onlyMissing && c.initiative != null ? c : { ...c, initiative: roll(initFormula(c)).total }))
  await save(list)
}
function start() { save(combat.value.combatants, { active: true, round: 1, turn: 0 }) }
function next() {
  const n = order.value.length
  if (!n) return
  let turn = combat.value.turn + 1
  let round = combat.value.round
  if (turn >= n) { turn = 0; round++ }
  save(combat.value.combatants, { turn, round })
}
function prev() {
  const n = order.value.length
  let turn = combat.value.turn - 1
  let round = combat.value.round
  if (turn < 0) { turn = n - 1; round = Math.max(1, round - 1) }
  save(combat.value.combatants, { turn, round })
}
function end() { if (confirm('Encerrar o combate?')) save(combat.value.combatants, { active: false }) }

// --- Dano em ameaças
const amount = ref({})
function hurt(c, sign) {
  const v = Number(amount.value[c.id]) || 0
  if (!v) return
  patchC(c.id, { pv: Math.max(0, Math.min(c.pvMax, (c.pv || 0) - sign * v)) })
  amount.value[c.id] = ''
}
async function hurtAgent(c, sign) {
  const v = Number(amount.value[c.id]) || 0
  const s = sheetById.value[c.refId]
  if (!v || !s) return
  try { await backend.update(`characters/${s.id}`, { 'stats.pv.current': s.stats.pv.current - sign * v }) } catch (e) { toastError(e) }
  amount.value[c.id] = ''
}
function toggleCond(c, cond) {
  const l = c.conditions || []
  patchC(c.id, { conditions: l.includes(cond) ? l.filter((x) => x !== cond) : [...l, cond] })
}
const viewing = ref(null)
const creatureOf = (c) => allCreatures.value.find((x) => x.id === c.refId)
</script>

<template>
  <p v-if="loading" class="muted">Carregando…</p>
  <p v-else-if="!combat" class="error">Combate não encontrado.</p>
  <div v-else class="stack">
    <div class="row between">
      <div>
        <h1>{{ combat.name }}</h1>
        <p class="muted">{{ combat.active ? `Rodada ${combat.round} · vez de ${current?.name || '—'}` : 'Combate não iniciado' }}</p>
      </div>
      <div class="row">
        <router-link class="btn" :to="`/campanha/${id}`">Campanha</router-link>
        <template v-if="isGm">
          <button class="btn" @click="adding = true">+ Participantes</button>
          <button class="btn" @click="rollAllInit(true)">Rolar iniciativas</button>
          <button v-if="!combat.active" class="btn primary" :disabled="!order.length" @click="start">Iniciar</button>
          <template v-else>
            <button class="btn" @click="prev">◀ Anterior</button>
            <button class="btn primary" @click="next">Próximo ▶</button>
            <button class="btn danger" @click="end">Encerrar</button>
          </template>
        </template>
      </div>
    </div>

    <section class="panel">
      <p v-if="!list.length" class="muted">Nenhum participante. {{ isGm ? 'Use "+ Participantes" para montar o encontro.' : '' }}</p>
      <div v-for="c in order.filter((x) => isGm || !x.hidden)" :key="c.id" class="cb" :class="{ now: current?.id === c.id, hidden: c.hidden, down: c.kind !== 'agent' && c.pv <= 0 }">
        <div class="init">
          <input v-if="isGm" type="number" :value="c.initiative" placeholder="—" :aria-label="'Iniciativa de ' + c.name" @change="patchC(c.id, { initiative: $event.target.value === '' ? null : Number($event.target.value) })" />
          <strong v-else>{{ c.initiative ?? '—' }}</strong>
          <button v-if="isGm || (c.kind === 'agent' && sheetById[c.refId]?.uid === user.uid)" class="btn small" @click="rollInit(c)">🎲</button>
        </div>
        <div class="pic" :style="c.imageUrl ? { backgroundImage: `url(${$img(c.imageUrl)})` } : {}"></div>
        <div class="grow stack" style="gap:.25rem">
          <div class="row between">
            <div class="row" style="gap:.4rem">
              <router-link v-if="c.kind === 'agent'" :to="`/agente/${c.refId}`"><strong>{{ c.name }}</strong></router-link>
              <button v-else-if="creatureOf(c)" class="linkish" @click="viewing = creatureOf(c)"><strong>{{ c.name }}</strong></button>
              <strong v-else>{{ c.name }}</strong>
              <span class="tag">{{ { agent: 'agente', threat: 'ameaça', custom: 'outro' }[c.kind] }}</span>
              <span v-if="c.hidden" class="tag">oculto</span>
            </div>
            <div v-if="isGm" class="row" style="gap:.25rem">
              <button v-if="c.kind !== 'agent'" class="btn small ghost" @click="patchC(c.id, { hidden: !c.hidden })">{{ c.hidden ? 'Revelar' : 'Ocultar' }}</button>
              <button class="btn small ghost" @click="remove(c)">✕</button>
            </div>
          </div>
          <div class="row small">
            <template v-if="c.kind === 'agent' && sheetById[c.refId]">
              <span>PV {{ sheetById[c.refId].stats.pv.current }}/{{ sheetById[c.refId].calc.pv }}</span>
              <span>Def {{ sheetById[c.refId].calc.defense }}</span>
            </template>
            <template v-else-if="c.kind !== 'agent'">
              <span v-if="isGm">PV {{ c.pv }}/{{ c.pvMax }}</span>
              <span v-else>{{ c.pv <= 0 ? 'Derrotado' : c.pv < c.pvMax / 2 ? 'Machucado' : 'De pé' }}</span>
              <span v-if="isGm">Def {{ c.defense }}</span>
            </template>
            <span v-for="cd in c.conditions" :key="cd" class="tag accent">{{ cd }}</span>
          </div>
          <div v-if="isGm" class="row small" style="gap:.3rem">
            <input v-model="amount[c.id]" type="number" placeholder="valor" style="width:5rem;padding:.15rem .3rem" :aria-label="'Valor para ' + c.name" />
            <button class="btn small" @click="c.kind === 'agent' ? hurtAgent(c, 1) : hurt(c, 1)">Dano</button>
            <button class="btn small" @click="c.kind === 'agent' ? hurtAgent(c, -1) : hurt(c, -1)">Curar</button>
            <select style="width:auto;padding:.1rem .3rem" @change="toggleCond(c, $event.target.value); $event.target.value = ''">
              <option value="">± condição</option><option v-for="cd in CONDITIONS" :key="cd" :value="cd">{{ (c.conditions || []).includes(cd) ? '✓ ' : '' }}{{ cd }}</option></select>
          </div>
        </div>
      </div>
    </section>

    <ModalBox v-if="adding" title="Montar o encontro" @close="adding = false">
      <h3>Agentes da campanha</h3>
      <div class="row">
        <button v-for="s in Object.values(sheetById)" :key="s.id" class="btn small" @click="addAgent(s)">{{ s.name }}</button>
        <button class="btn small primary" @click="addAllAgents">Todos</button>
      </div>
      <hr />
      <h3>Ameaças do catálogo</h3>
      <div class="row"><label class="inline">Quantidade <input type="number" v-model.number="qty" min="1" max="20" style="width:4rem" /></label></div>
      <p v-if="!allCreatures.length" class="small muted">Nenhuma ameaça cadastrada. Crie em Homebrew → Ameaças.</p>
      <div v-for="cr in allCreatures" :key="cr.id" class="row between" style="padding:.3rem 0;border-bottom:1px solid var(--line)">
        <span>{{ cr.name }} <span class="small muted">VD {{ cr.data?.vd ?? '?' }} · PV {{ cr.data?.pv ?? '?' }}</span></span>
        <button class="btn small" @click="addCreature(cr)">Adicionar</button>
      </div>
      <hr />
      <h3>Outro participante</h3>
      <div class="grid form">
        <div><label>Nome</label><input v-model="custom.name" /></div>
        <div><label>PV</label><input type="number" v-model.number="custom.pv" /></div>
        <div><label>Defesa</label><input type="number" v-model.number="custom.defense" /></div>
        <div><label>Bônus de iniciativa</label><input type="number" v-model.number="custom.initBonus" /></div>
      </div>
      <button class="btn" style="margin-top:.5rem" @click="addCustom">Adicionar</button>
    </ModalBox>

    <ModalBox v-if="viewing" :title="viewing.name" @close="viewing = null">
      <CreatureCard :creature="viewing" :campaign-id="id" />
    </ModalBox>
  </div>
</template>

<style scoped>
.cb { display: flex; gap: .7rem; align-items: center; padding: .6rem; border: 1px solid var(--line); border-radius: 10px; background: var(--bg2); margin-bottom: .5rem; }
.cb.now { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) inset; }
.cb.hidden { opacity: .7; border-style: dashed; }
.cb.down { opacity: .5; }
.init { display: flex; flex-direction: column; align-items: center; gap: .2rem; width: 4.2rem; }
.init input { text-align: center; padding: .2rem; }
.pic { width: 56px; height: 56px; border-radius: 10px; background: var(--panel2) center/cover no-repeat; flex-shrink: 0; }
.linkish { background: none; border: 0; color: var(--accent); cursor: pointer; padding: 0; }
</style>
