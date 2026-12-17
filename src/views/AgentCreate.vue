<script setup>
import { ref, reactive, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'
import { backend } from '../backend/index.js'
import { ATTRIBUTES, CLASSES, ORIGINS, SKILLS, NEX_VALUES, blankSheet, fillCurrentToMax, computeStats, uid } from '../game/rules.js'
import ImagePicker from '../components/ImagePicker.vue'
import { toastError } from '../composables/useToast.js'

const router = useRouter()
const { user } = useAuth()
const steps = ['Atributos', 'Origem', 'Classe', 'Toques finais']
const step = ref(0)
const sheet = reactive(blankSheet(user.value.uid))
sheet.player = user.value.displayName

// --- Atributos: todos começam em 1, 4 pontos para distribuir, máximo 3;
// pode reduzir UM atributo para 0 e ganhar 1 ponto extra.
const TOTAL = 9
const used = computed(() => ATTRIBUTES.reduce((s, a) => s + sheet.attributes[a.key], 0))
const left = computed(() => TOTAL - used.value)
const zeros = computed(() => ATTRIBUTES.filter((a) => sheet.attributes[a.key] === 0).length)
function inc(k) { if (left.value > 0 && sheet.attributes[k] < 3) sheet.attributes[k]++ }
function dec(k) {
  const v = sheet.attributes[k]
  if (v > 1 || (v === 1 && zeros.value === 0)) sheet.attributes[k]--
}

// --- Origem
const originName = ref('')
const customOrigin = reactive({ name: '', skills: [] })
const origin = computed(() => ORIGINS.find((o) => o.name === originName.value) || (originName.value === '__custom' ? { name: customOrigin.name, skills: customOrigin.skills, power: '' } : null))

// --- Classe e perícias
const chosenSkills = ref([])
const cls = computed(() => CLASSES[sheet.className])
const fixedSkills = computed(() => new Set([...(origin.value?.skills || []), ...cls.value.fixedSkills]))
const freeCount = computed(() => Math.max(0, cls.value.freeSkills(sheet.attributes.int)))
function toggleSkill(k) {
  const i = chosenSkills.value.indexOf(k)
  if (i >= 0) chosenSkills.value.splice(i, 1)
  else if (chosenSkills.value.length < freeCount.value || sheet.className === 'personalizada') chosenSkills.value.push(k)
}

const preview = computed(() => computeStats(sheet))
const canNext = computed(() => [
  left.value === 0,
  !!origin.value?.name,
  true,
  !!sheet.name.trim(),
][step.value])

const busy = ref(false)
async function finish() {
  busy.value = true
  try {
    sheet.origin = origin.value.name
    for (const k of [...fixedSkills.value, ...chosenSkills.value]) sheet.skills[k].training = 5
    if (origin.value.power) sheet.abilities.push({ id: uid(), name: origin.value.power, source: 'Origem', description: '' })
    fillCurrentToMax(sheet)
    const id = await backend.create('characters', { ...sheet, createdAt: backend.now(), updatedAt: backend.now() })
    router.push(`/agente/${id}`)
  } catch (e) { toastError(e); busy.value = false }
}
</script>

<template>
  <h1>Novo agente</h1>
  <ol class="steps">
    <li v-for="(s, i) in steps" :key="s" :class="{ active: i === step, done: i < step }">{{ i + 1 }}. {{ s }}</li>
  </ol>

  <section v-if="step === 0" class="panel">
    <h2>Atributos</h2>
    <p class="muted small">Todos começam em 1. Distribua 4 pontos (máximo 3 em cada). Você pode baixar um atributo para 0 para ganhar 1 ponto.</p>
    <p>Pontos restantes: <strong :class="left === 0 ? 'ok' : ''">{{ left }}</strong></p>
    <div class="grid form">
      <div v-for="a in ATTRIBUTES" :key="a.key" class="attr panel">
        <div class="small muted">{{ a.label }}</div>
        <div class="row" style="justify-content:center">
          <button class="btn icon" :aria-label="'Diminuir ' + a.label" @click="dec(a.key)">−</button>
          <span class="val">{{ sheet.attributes[a.key] }}</span>
          <button class="btn icon" :aria-label="'Aumentar ' + a.label" @click="inc(a.key)">+</button>
        </div>
      </div>
    </div>
  </section>

  <section v-if="step === 1" class="panel">
    <h2>Origem</h2>
    <div class="grid cards">
      <button v-for="o in ORIGINS" :key="o.name" class="opt" :class="{ sel: originName === o.name }" @click="originName = o.name">
        <strong>{{ o.name }}</strong>
        <span class="small muted">{{ o.skills.map((k) => SKILLS.find((s) => s.key === k).label).join(', ') || 'Perícias definidas pelo mestre' }}</span>
        <span class="small">Poder: {{ o.power }}</span>
      </button>
      <button class="opt" :class="{ sel: originName === '__custom' }" @click="originName = '__custom'">
        <strong>Outra origem</strong><span class="small muted">De outro livro ou homebrew</span>
      </button>
    </div>
    <div v-if="originName === '__custom'" class="stack" style="margin-top:1rem">
      <div><label>Nome da origem</label><input v-model="customOrigin.name" /></div>
      <div>
        <label>Perícias treinadas pela origem</label>
        <div class="row small">
          <label v-for="s in SKILLS" :key="s.key" class="inline"><input type="checkbox" :value="s.key" v-model="customOrigin.skills" /> {{ s.label }}</label>
        </div>
      </div>
    </div>
  </section>

  <section v-if="step === 2" class="panel">
    <h2>Classe</h2>
    <div class="grid cards">
      <button v-for="(c, k) in CLASSES" :key="k" class="opt" :class="{ sel: sheet.className === k }" @click="sheet.className = k; chosenSkills = []">
        <strong>{{ c.label }}</strong>
        <span v-if="k !== 'personalizada'" class="small muted">PV {{ c.pv[0] }}+VIG · PE {{ c.pe[0] }}+PRE · SAN {{ c.san[0] }}</span>
        <span class="small">{{ c.skillsHint }}</span>
      </button>
    </div>
    <h3 style="margin-top:1rem">Perícias treinadas</h3>
    <p class="small muted">Da origem/classe (automáticas): {{ [...fixedSkills].map((k) => SKILLS.find((s) => s.key === k).label).join(', ') || 'nenhuma' }}.
      Escolha mais {{ freeCount }} ({{ chosenSkills.length }} escolhidas).</p>
    <div class="row small">
      <label v-for="s in SKILLS" :key="s.key" class="inline" :class="{ muted: fixedSkills.has(s.key) }">
        <input type="checkbox" :disabled="fixedSkills.has(s.key)" :checked="fixedSkills.has(s.key) || chosenSkills.includes(s.key)" @change="toggleSkill(s.key)" /> {{ s.label }}
      </label>
    </div>
  </section>

  <section v-if="step === 3" class="panel stack">
    <h2>Toques finais</h2>
    <div class="grid form">
      <div><label>Nome do agente *</label><input v-model="sheet.name" /></div>
      <div><label>Jogador(a)</label><input v-model="sheet.player" /></div>
      <div><label>NEX inicial</label><select v-model.number="sheet.nex"><option v-for="n in NEX_VALUES" :key="n" :value="n">{{ n }}%</option></select></div>
      <div v-if="cls.trilhas.length"><label>Trilha (a partir de NEX 10%)</label>
        <select v-model="sheet.trilha"><option value="">—</option><option v-for="t in cls.trilhas" :key="t">{{ t }}</option></select></div>
      <div><label class="inline" style="margin-top:1.6rem"><input type="checkbox" v-model="sheet.useDetermination" /> Usar Determinação (PD) no lugar de PE e SAN</label></div>
    </div>
    <ImagePicker v-model="sheet.imageUrl" label="Retrato" />
    <p class="small muted">Prévia: PV {{ preview.pv }} · {{ sheet.useDetermination ? `PD ${preview.pd}` : `PE ${preview.pe} · SAN ${preview.san}` }} · Defesa {{ preview.defense }}</p>
  </section>

  <div class="row between" style="margin-top:1rem">
    <button class="btn" :disabled="step === 0" @click="step--">Voltar</button>
    <button v-if="step < 3" class="btn primary" :disabled="!canNext" @click="step++">Próximo</button>
    <button v-else class="btn primary" :disabled="!canNext || busy" @click="finish">Criar agente</button>
  </div>
</template>

<style scoped>
.steps { display: flex; gap: .5rem; list-style: none; padding: 0; margin: 0 0 1rem; flex-wrap: wrap; }
.steps li { padding: .3rem .7rem; border-radius: 99px; background: var(--panel); border: 1px solid var(--line); color: var(--muted); font-size: .9rem; }
.steps li.active { border-color: var(--accent); color: var(--text); }
.steps li.done { color: var(--ok); }
.attr { text-align: center; padding: .7rem; }
.val { font-size: 2rem; font-weight: 700; width: 2.5rem; text-align: center; }
.opt { display: flex; flex-direction: column; gap: .25rem; text-align: left; background: var(--bg2); border: 1px solid var(--line); border-radius: 10px; padding: .7rem; cursor: pointer; color: var(--text); }
.opt:hover { border-color: var(--accent2); }
.opt.sel { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) inset; }
</style>
