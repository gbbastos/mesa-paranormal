<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'
import { useDoc, useList } from '../composables/useLive.js'
import { backend } from '../backend/index.js'
import { computeStats, normalizeSheet, SKILLS, skillBonus, CONDITIONS } from '../game/rules.js'
import { roll, testFormula } from '../game/dice.js'
import { rollAndLog } from '../lib/log.js'
import CampaignLog from '../components/CampaignLog.vue'
import StatBar from '../components/StatBar.vue'
import { toast, toastError } from '../composables/useToast.js'

const route = useRoute()
const { user } = useAuth()
const id = route.params.id
const { data: camp, loading } = useDoc(`campaigns/${id}`)
const isGm = computed(() => camp.value?.gmUid === user.value.uid)
const chars = useList(() => (isGm.value ? { col: 'characters', where: [['campaignId', '==', id]] } : null))
const sheets = computed(() => chars.data.value.map((c) => { const s = { ...normalizeSheet(c), id: c.id }; return { ...s, calc: computeStats(s) } }))
const gmDoc = useDoc(() => (isGm.value ? `campaigns/${id}/private/gm` : null))
const notes = ref('')
let notesTimer
watch(() => gmDoc.data.value?.notes, (v) => { if (v !== undefined && v !== notes.value) notes.value = v }, { immediate: true })
function saveNotes() {
  clearTimeout(notesTimer)
  notesTimer = setTimeout(() => backend.set(`campaigns/${id}/private/gm`, { notes: notes.value }, true).catch(toastError), 600)
}

async function setStat(c, k, v) {
  try { await backend.update(`characters/${c.id}`, { [`stats.${k}.current`]: v }) } catch (e) { toastError(e) }
}
async function toggleCond(c, cond) {
  const list = c.conditions || []
  try { await backend.update(`characters/${c.id}`, { conditions: list.includes(cond) ? list.filter((x) => x !== cond) : [...list, cond] }) } catch (e) { toastError(e) }
}

// Teste em grupo: rola a mesma perícia para todos os agentes e publica no log.
const groupSkill = ref('percepcao')
const groupResults = ref([])
async function groupRoll(publish) {
  const sk = SKILLS.find((x) => x.key === groupSkill.value)
  groupResults.value = []
  for (const c of sheets.value) {
    const f = testFormula(c.attributes[sk.attr], skillBonus(c, sk.key))
    try {
      const r = publish
        ? await rollAndLog({ campaignId: id, formula: f, label: `${sk.label} (pedido pelo mestre)`, author: c.name, characterId: c.id, uid: user.value.uid })
        : roll(f)
      groupResults.value.push({ name: c.name, total: r.total, text: r.text })
    } catch (e) { toastError(e) }
  }
  groupResults.value.sort((a, b) => b.total - a.total)
}

// Rolagem secreta do mestre (não vai para o log).
const secret = ref('1d20')
const secretResults = ref([])
function secretRoll() {
  try { const r = roll(secret.value); secretResults.value.unshift({ f: r.formula, total: r.total, text: r.text }); secretResults.value.splice(10) } catch (e) { toastError(e) }
}

const DTS = [['Fácil', 5], ['Média', 10], ['Difícil', 15], ['Muito difícil', 20], ['Formidável', 25], ['Heroica', 30], ['Quase impossível', 40]]
</script>

<template>
  <p v-if="loading" class="muted">Carregando…</p>
  <p v-else-if="!isGm" class="error">Só o mestre da campanha vê o escudo.</p>
  <div v-else class="stack">
    <div class="row between">
      <h1>Escudo do mestre · {{ camp.name }}</h1>
      <div class="row"><router-link class="btn" :to="`/campanha/${id}`">Campanha</router-link><router-link class="btn" :to="`/campanha/${id}/mesa`">Mesa virtual</router-link></div>
    </div>
    <div class="gm">
      <div class="stack">
        <section class="panel">
          <h2>Agentes</h2>
          <p v-if="!sheets.length" class="muted small">Nenhum agente na campanha.</p>
          <div class="grid two">
            <div v-for="c in sheets" :key="c.id" class="agent stack">
              <div class="row between">
                <router-link :to="`/agente/${c.id}`"><strong>{{ c.name }}</strong></router-link>
                <span class="small muted">Def {{ c.calc.defense }} · Esq {{ c.calc.dodge }} · DT rit. {{ c.calc.ritualDt }}</span>
              </div>
              <template v-if="c.gmCanEdit !== false">
                <StatBar label="PV" :current="c.stats.pv.current" :max="c.calc.pv" color="var(--pv)" editable @change="setStat(c, 'pv', $event)" />
                <template v-if="!c.useDetermination">
                  <StatBar label="PE" :current="c.stats.pe.current" :max="c.calc.pe" color="var(--pe)" editable @change="setStat(c, 'pe', $event)" />
                  <StatBar label="SAN" :current="c.stats.san.current" :max="c.calc.san" color="var(--san)" editable @change="setStat(c, 'san', $event)" />
                </template>
                <StatBar v-else label="PD" :current="c.stats.pd.current" :max="c.calc.pd" color="var(--pd)" editable @change="setStat(c, 'pd', $event)" />
              </template>
              <p v-else class="small muted">O jogador não permitiu edição pelo mestre. PV {{ c.stats.pv.current }}/{{ c.calc.pv }}</p>
              <div class="row small" style="gap:.3rem">
                <span v-for="cd in c.conditions" :key="cd" class="tag accent">{{ cd }}</span>
                <select v-if="c.gmCanEdit !== false" style="width:auto;padding:.1rem .3rem" @change="toggleCond(c, $event.target.value); $event.target.value = ''">
                  <option value="">± condição</option><option v-for="cd in CONDITIONS" :key="cd" :value="cd">{{ (c.conditions || []).includes(cd) ? '✓ ' : '' }}{{ cd }}</option></select>
              </div>
              <div class="small muted">Percepção {{ skillBonus(c, 'percepcao') }} · Vontade {{ skillBonus(c, 'vontade') }} · Reflexos {{ skillBonus(c, 'reflexos') }} · Fortitude {{ skillBonus(c, 'fortitude') }}</div>
            </div>
          </div>
        </section>

        <section class="panel">
          <h2>Teste em grupo</h2>
          <div class="row">
            <select v-model="groupSkill" style="width:auto"><option v-for="s in SKILLS" :key="s.key" :value="s.key">{{ s.label }}</option></select>
            <button class="btn" @click="groupRoll(false)">Rolar em segredo</button>
            <button class="btn primary" @click="groupRoll(true)">Rolar e publicar no log</button>
          </div>
          <table v-if="groupResults.length" style="margin-top:.6rem">
            <tr v-for="r in groupResults" :key="r.name"><td>{{ r.name }}</td><td><strong>{{ r.total }}</strong></td><td class="small muted">{{ r.text }}</td></tr>
          </table>
        </section>

        <section class="panel">
          <h2>Anotações do mestre <span class="small muted">(só você vê)</span></h2>
          <textarea v-model="notes" style="min-height:220px" @input="saveNotes" />
        </section>
      </div>

      <div class="stack">
        <section class="panel">
          <h3>Rolagem secreta</h3>
          <form class="row" style="flex-wrap:nowrap" @submit.prevent="secretRoll"><input v-model="secret" aria-label="Fórmula secreta" /><button class="btn primary">Rolar</button></form>
          <div v-for="(r, i) in secretResults" :key="i" class="small"><strong>{{ r.total }}</strong> <span class="muted">{{ r.f }} → {{ r.text }}</span></div>
        </section>
        <section class="panel">
          <h3>Dificuldades (DT)</h3>
          <table class="small"><tr v-for="[l, v] in DTS" :key="l"><td>{{ l }}</td><td>{{ v }}</td></tr></table>
        </section>
        <section class="panel">
          <h3>Log</h3>
          <CampaignLog :campaign-id="id" height="420px" />
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.gm { display: grid; grid-template-columns: 1fr 360px; gap: 1rem; align-items: start; }
.agent { background: var(--bg2); border: 1px solid var(--line); border-radius: 10px; padding: .7rem; }
@media (max-width: 1000px) { .gm { grid-template-columns: 1fr; } }
</style>
