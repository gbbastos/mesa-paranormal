<script setup>
import { computed, ref, watch, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'
import { useEditableDoc } from '../composables/useSheet.js'
import { useDoc, useList } from '../composables/useLive.js'
import {
  ATTRIBUTES, SKILLS, TRAINING, CLASSES, ORIGINS, ELEMENTS, ELEMENT_COLORS, NEX_VALUES, CONDITIONS,
  DAMAGE_TYPES, ITEM_CATEGORIES, computeStats, skillBonus, patenteFor, uid, normalizeSheet, AUTOMATIONS, automationFor,
} from '../game/rules.js'
import { testFormula, multiplyDice, roll as rollDice } from '../game/dice.js'
import { rollAndLog } from '../lib/log.js'
import { toast, toastError } from '../composables/useToast.js'
import StatBar from '../components/StatBar.vue'
import EntryList from '../components/EntryList.vue'
import ImagePicker from '../components/ImagePicker.vue'
import CampaignLog from '../components/CampaignLog.vue'
import ModalBox from '../components/ModalBox.vue'
import { useCompendium } from '../composables/useCompendium.js'
import { SHEET_TARGET, toSheetEntry, weaponAttack, isWeapon } from '../lib/compendium.js'

const route = useRoute()
const { user } = useAuth()
const id = route.params.id
const { local: s, loading, missing, saving } = useEditableDoc(`characters/${id}`, { normalize: normalizeSheet })
const campaign = useDoc(() => (s.value?.campaignId ? `campaigns/${s.value.campaignId}` : null))
const myCampaigns = useList(() => ({ col: 'campaigns', where: [['members', 'array-contains', user.value.uid]] }))

const isOwner = computed(() => s.value?.uid === user.value.uid)
const isGm = computed(() => campaign.data.value?.gmUid === user.value.uid)
const canEdit = computed(() => isOwner.value || (isGm.value && s.value?.gmCanEdit !== false))
const c = computed(() => (s.value ? computeStats(s.value) : null))
const cls = computed(() => CLASSES[s.value?.className] || CLASSES.personalizada)
const patente = computed(() => patenteFor(s.value?.prestige))
const tab = ref('combate')
const tabs = computed(() => [
  ['combate', 'Combate'], ['habilidades', 'Habilidades'], ['rituais', 'Rituais'],
  ['inventario', 'Inventário'], ['descricao', 'Descrição'], ['config', 'Ajustes'],
  ...(s.value?.campaignId ? [['log', 'Log da campanha']] : []),
])
const author = computed(() => s.value?.name || user.value.displayName)

// --- Rolagens
async function doRoll(formula, label, extra = {}) {
  try {
    const r = await rollAndLog({
      campaignId: s.value.campaignId, formula, label, attrs: s.value.attributes,
      author: author.value, characterId: id, uid: user.value.uid, ...extra,
    })
    toast({ roll: r, timeout: 6000 })
    return r
  } catch (e) { toastError(e) }
}
const rollAttr = (a) => doRoll(testFormula(s.value.attributes[a.key]), `Teste de ${a.label}`)
function rollSkill(sk) {
  const pen = c.value.overloaded && ['acrobacia', 'crime', 'furtividade'].includes(sk.key) ? -5 : 0
  return doRoll(testFormula(s.value.attributes[sk.attr], skillBonus(s.value, sk.key) + pen), sk.label)
}
async function rollAttack(atk) {
  try {
    const sk = SKILLS.find((x) => x.key === atk.skill) || SKILLS.find((x) => x.key === 'luta')
    const testF = testFormula(s.value.attributes[sk.attr], skillBonus(s.value, sk.key) + (Number(atk.bonus) || 0))
    const test = rollDice(testF, s.value.attributes)
    const nat = test.parts[0]?.kept?.length === 1 ? test.parts[0].rolls[test.parts[0].kept[0]] : null
    const crit = nat != null && nat >= (Number(atk.critRange) || 20)
    const dmgF = crit ? multiplyDice(atk.damage || '1d4', atk.critMult || 2) : (atk.damage || '1d4')
    const dmg = rollDice(dmgF, s.value.attributes)
    // Grava como uma entrada só (teste + dano).
    const r = await rollAndLog({
      campaignId: s.value.campaignId, formula: testF, label: `Ataque: ${atk.name}`, attrs: s.value.attributes,
      author: author.value, characterId: id, uid: user.value.uid, critRange: Number(atk.critRange) || 20,
      extra: { damage: { formula: dmg.formula, total: dmg.total, text: dmg.text, type: atk.damageType || '' } },
    })
    toast({ roll: r, timeout: 7000 })
    toast(`Dano${crit ? ' (crítico)' : ''}: ${dmg.total} ${atk.damageType || ''} — ${dmg.text}`, { timeout: 7000 })
  } catch (e) { toastError(e) }
}
const freeFormula = ref('')
const rollFree = () => freeFormula.value.trim() && doRoll(freeFormula.value.trim(), 'Rolagem livre')

// --- Recursos
const resKey = computed(() => (s.value?.useDetermination ? 'pd' : 'pe'))
function spend(cost, what) {
  const n = Number(cost) || 0
  if (!n) return
  const k = resKey.value
  const cur = s.value.stats[k].current
  if (cur < n) return toast({ type: 'error', text: `${k.toUpperCase()} insuficiente para ${what}.` })
  s.value.stats[k].current = cur - n
  toast(`${what}: −${n} ${k.toUpperCase()}`)
}
function setStat(k, v) { s.value.stats[k].current = Math.max(-999, Math.min(9999, v)) }
function restoreAll() {
  if (!confirm('Restaurar PV, PE, SAN e PD ao máximo?')) return
  for (const k of ['pv', 'pe', 'san', 'pd']) s.value.stats[k].current = c.value[k]
}
function toggleCondition(cond) {
  const list = s.value.conditions || []
  s.value.conditions = list.includes(cond) ? list.filter((x) => x !== cond) : [...list, cond]
}

// --- Homebrew e Compêndio para inserir na ficha
const hbType = ref(null)
const hbQ = ref('')
const compendium = useCompendium()
const hbMine = useList(() => (hbType.value ? { col: 'homebrew', where: [['uid', '==', user.value.uid], ['type', '==', hbType.value]] } : null))
const hbPublic = useList(() => (hbType.value ? { col: 'homebrew', where: [['public', '==', true], ['type', '==', hbType.value]] } : null))
const hbOptions = computed(() => {
  const m = new Map(); [...hbMine.data.value, ...hbPublic.data.value].forEach((h) => m.set(h.id, h))
  const term = hbQ.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const fold = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return [...m.values(), ...(hbType.value ? compendium.byType(hbType.value) : [])]
    .filter((h) => !term || fold(h.name).includes(term) || fold(h.data?.source).includes(term))
    .sort((a, b) => a.name.localeCompare(b.name))
})
let presetQ = ''
watch(hbType, () => { hbQ.value = presetQ; presetQ = '' })
function openPicker(type, q = '') { presetQ = q; hbType.value = type; if (tab.value !== { ritual: 'rituais', item: 'inventario', ability: 'habilidades' }[type]) tab.value = { ritual: 'rituais', item: 'inventario', ability: 'habilidades' }[type] }

// --- Subir (ou descer) de NEX: atualiza os valores atuais pela diferença dos máximos,
// como no site antigo, e mostra o que o novo NEX dá.
const levelUp = ref(null)
function changeNex(newNex) {
  const oldNex = s.value.nex
  if (newNex === oldNex) return
  const { gains: all, before, after } = withMaxDelta(() => { s.value.nex = newNex })
  const shown = s.value.useDetermination ? ['pv', 'pd'] : ['pv', 'pe', 'san']
  const gains = Object.fromEntries(Object.entries(all).filter(([k]) => shown.includes(k)))
  if (newNex > oldNex) levelUp.value = { from: oldNex, to: newNex, gains, ritualDt: after.ritualDt - before.ritualDt, peTurn: after.peTurn - before.peTurn }
}
const fold = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const levelSteps = computed(() => {
  const lu = levelUp.value
  if (!lu) return []
  const clsData = compendium.byType('class').find((x) => fold(x.name) === fold(cls.value.label))
  const trail = fold(s.value.trilha)
  const have = new Set((s.value.abilities || []).map((a) => fold(a.name)))
  return NEX_VALUES.filter((n) => n > lu.from && n <= lu.to).map((n) => {
    const idx = NEX_VALUES.indexOf(n)
    const text = clsData?.data?.table?.[idx]?.replace(/^NEX \d+%:\s*/, '') || ''
    const trailAbilities = trail ? compendium.byType('ability').filter((a) => fold(a.data?.source).startsWith(`trilha ${trail} (`) && a.name.startsWith(`NEX ${n}%`)) : []
    return {
      nex: n, text,
      trail: trailAbilities.map((a) => ({ item: a, has: have.has(fold(a.name)) })),
      classPower: /poder de (combatente|especialista|ocultista)/i.test(text),
      ritual: /escolhido pelo outro lado|ritual/i.test(text) && cls.value.label === 'Ocultista',
      reminders: /aumento de atributo/i.test(text) || /grau de treinamento/i.test(text) || /versatilidade/i.test(text),
    }
  })
})
function addTrail(a) { insertHomebrew(a) }
const autoText = (a) => { const id = a.auto ? (typeof a.auto === 'string' ? a.auto : automationFor(a.name)) : null; return id ? `automático: ${AUTOMATIONS[id].text}` : '' }
// Aplica uma mudança e soma a diferença dos máximos aos valores atuais (como o site antigo fazia).
function withMaxDelta(change) {
  const before = computeStats(s.value)
  change()
  const after = computeStats(s.value)
  const gains = {}
  for (const k of ['pv', 'pe', 'san', 'pd']) {
    const d = after[k] - before[k]
    if (!d) continue
    gains[k] = d
    s.value.stats[k].current = Math.max(0, Math.min(after[k], (Number(s.value.stats[k].current) || 0) + d))
  }
  return { gains, before, after }
}
function insertHomebrew(h, asAttack = false) {
  const target = asAttack ? 'attacks' : SHEET_TARGET[h.type]
  withMaxDelta(() => { s.value[target] = [...(s.value[target] || []), asAttack ? weaponAttack(h) : toSheetEntry(h)] })
  toast(`"${h.name}" adicionado à ficha.`)
}

// --- Campos das listas
const abilityFields = [
  { key: 'name', label: 'Nome' }, { key: 'source', label: 'Origem (classe, trilha, poder…)' },
  { key: 'cost', label: 'Custo (PE/PD)', type: 'number' },
  { key: 'auto', label: 'Aplicar automático (Calejado, Potencial Aprimorado, Gatuno…)', type: 'checkbox' },
  { key: 'description', label: 'Descrição', type: 'textarea' },
]
const ritualFields = [
  { key: 'name', label: 'Nome' }, { key: 'element', label: 'Elemento', type: 'select', options: ELEMENTS },
  { key: 'circle', label: 'Círculo', type: 'number' }, { key: 'cost', label: 'Custo (PE/PD)', type: 'number' },
  { key: 'execution', label: 'Execução' }, { key: 'range', label: 'Alcance' }, { key: 'target', label: 'Alvo/Área' },
  { key: 'duration', label: 'Duração' }, { key: 'resistance', label: 'Resistência' },
  { key: 'damage', label: 'Dano/efeito rolável (ex.: 3d6+3)' },
  { key: 'description', label: 'Descrição (normal, discente, verdadeiro…)', type: 'textarea' },
]
const itemFields = [
  { key: 'name', label: 'Nome' }, { key: 'category', label: 'Categoria', type: 'select', options: ITEM_CATEGORIES },
  { key: 'space', label: 'Espaços', type: 'number' }, { key: 'quantity', label: 'Quantidade', type: 'number' },
  { key: 'defense', label: 'Defesa (proteção)', type: 'number' }, { key: 'equipped', label: 'Equipado', type: 'checkbox' },
  { key: 'description', label: 'Descrição', type: 'textarea' },
]
const attackFields = [
  { key: 'name', label: 'Nome' }, { key: 'skill', label: 'Perícia', type: 'select', options: ['luta', 'pontaria', 'ocultismo', 'atletismo', 'acrobacia', 'tecnologia'] },
  { key: 'bonus', label: 'Bônus no teste', type: 'number' }, { key: 'damage', label: 'Dano (ex.: 1d8+FOR)' },
  { key: 'damageType', label: 'Tipo de dano', type: 'select', options: DAMAGE_TYPES },
  { key: 'critRange', label: 'Margem de crítico', type: 'number' }, { key: 'critMult', label: 'Multiplicador', type: 'number' },
  { key: 'range', label: 'Alcance' }, { key: 'ammo', label: 'Munição' }, { key: 'notes', label: 'Observações', type: 'textarea' },
]
const itemCounts = computed(() => {
  const out = { I: 0, II: 0, III: 0, IV: 0 }
  for (const i of s.value?.inventory || []) if (out[i.category] !== undefined) out[i.category] += Number(i.quantity) || 1
  return out
})

// --- Links de live (OBS)
const liveBase = computed(() => `${location.origin}/agente/${id}/live`)
const copy = (t) => navigator.clipboard.writeText(t).then(() => toast('Link copiado.'))

function exportJson() {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(s.value, null, 2)], { type: 'application/json' }))
  a.download = `${(s.value.name || 'agente').replace(/[^\w-]+/g, '_')}.json`
  a.click()
}
</script>

<template>
  <p v-if="loading" class="muted">Carregando ficha…</p>
  <p v-else-if="missing || !s" class="error">Ficha não encontrada ou sem permissão para ver.</p>
  <div v-else class="sheet">
    <!-- Cabeçalho -->
    <section class="panel head">
      <div class="portrait" :style="s.imageUrl ? { backgroundImage: `url(${$img(s.imageUrl)})` } : {}">{{ s.imageUrl ? '' : '◈' }}</div>
      <div class="grow stack">
        <div class="row between">
          <input v-if="canEdit" v-model="s.name" class="name" aria-label="Nome do agente" />
          <h1 v-else>{{ s.name }}</h1>
          <div class="row small">
            <span class="muted">{{ saving ? 'Salvando…' : canEdit ? 'Salvo' : 'Somente leitura' }}</span>
            <button class="btn small" @click="exportJson">Exportar</button>
          </div>
        </div>
        <fieldset :disabled="!canEdit" class="grid form">
          <div><label>Classe</label><select v-model="s.className"><option v-for="(cl, k) in CLASSES" :key="k" :value="k">{{ cl.label }}</option></select></div>
          <div><label>Trilha</label>
            <input v-model="s.trilha" list="trilhas" /><datalist id="trilhas"><option v-for="t in cls.trilhas" :key="t" :value="t" /></datalist></div>
          <div><label>Origem</label><input v-model="s.origin" list="origens" /><datalist id="origens"><option v-for="o in ORIGINS" :key="o.name" :value="o.name" /></datalist></div>
          <div><label>NEX</label><select :value="s.nex" @change="changeNex(Number($event.target.value))"><option v-for="n in NEX_VALUES" :key="n" :value="n">{{ n }}%</option></select></div>
          <div><label>Afinidade</label><select v-model="s.affinity"><option value="">—</option><option v-for="e in ELEMENTS" :key="e">{{ e }}</option></select></div>
          <div><label>Pontos de prestígio</label><input type="number" v-model.number="s.prestige" /></div>
          <div><label>Jogador(a)</label><input v-model="s.player" /></div>
        </fieldset>
        <div class="row small">
          <span class="tag accent">{{ patente.name }}</span>
          <span class="tag">Limite de crédito: {{ patente.credit }}</span>
          <span class="tag">Itens: I {{ itemCounts.I }}/{{ patente.limits.I }} · II {{ itemCounts.II }}/{{ patente.limits.II }} · III {{ itemCounts.III }}/{{ patente.limits.III }} · IV {{ itemCounts.IV }}/{{ patente.limits.IV }}</span>
          <router-link v-if="campaign.data.value" class="tag" :to="`/campanha/${s.campaignId}`">Campanha: {{ campaign.data.value.name }}</router-link>
        </div>
      </div>
    </section>

    <div class="layout">
      <!-- Coluna lateral -->
      <aside class="stack">
        <section class="panel">
          <h3>Atributos <span class="small muted">(clique para rolar)</span></h3>
          <div class="attrs">
            <div v-for="a in ATTRIBUTES" :key="a.key" class="attr">
              <button class="attr-roll" :title="'Rolar ' + a.label" @click="rollAttr(a)">{{ s.attributes[a.key] }}</button>
              <span class="small">{{ a.short }}</span>
              <input v-if="canEdit" type="number" min="0" max="9" v-model.number="s.attributes[a.key]" :aria-label="a.label" class="attr-in" />
            </div>
          </div>
        </section>

        <section class="panel stack">
          <div class="row between"><h3 style="margin:0">Status</h3><button v-if="canEdit" class="btn small" @click="restoreAll">Restaurar</button></div>
          <StatBar label="PV" :current="s.stats.pv.current" :max="c.pv" color="var(--pv)" :editable="canEdit" @change="setStat('pv', $event)" />
          <template v-if="!s.useDetermination">
            <StatBar label="PE" :current="s.stats.pe.current" :max="c.pe" color="var(--pe)" :editable="canEdit" @change="setStat('pe', $event)" />
            <StatBar label="SAN" :current="s.stats.san.current" :max="c.san" color="var(--san)" :editable="canEdit" @change="setStat('san', $event)" />
          </template>
          <StatBar v-else label="PD" :current="s.stats.pd.current" :max="c.pd" color="var(--pd)" :editable="canEdit" @change="setStat('pd', $event)" />
          <div class="grid derived small">
            <div><span class="muted">Defesa</span><strong>{{ c.defense }}</strong></div>
            <div><span class="muted">Esquiva</span><strong>{{ c.dodge }}</strong></div>
            <div><span class="muted">Bloqueio (RD)</span><strong>{{ c.block }}</strong></div>
            <div><span class="muted">Deslocamento</span><strong>{{ c.movement }}m</strong></div>
            <div><span class="muted">{{ s.useDetermination ? 'PD' : 'PE' }}/rodada</span><strong>{{ c.peTurn }}</strong></div>
            <div><span class="muted">DT rituais</span><strong>{{ c.ritualDt }}</strong></div>
            <div><span class="muted">Carga</span><strong :class="{ error: c.overloaded }">{{ c.load }}/{{ c.maxLoad }}</strong></div>
            <div><span class="muted">Proteção</span><strong>{{ c.protection }}</strong></div>
          </div>
          <div v-if="s.stats.pv.current <= 0 || s.stats.san.current <= 0" class="small">
            <div v-if="s.stats.pv.current <= 0" class="row"><span class="error">Morrendo</span>
              <label v-for="n in 3" :key="'d' + n" class="inline"><input type="checkbox" :disabled="!canEdit" :checked="s.deathMarks >= n" @change="s.deathMarks = s.deathMarks >= n ? n - 1 : n" /></label></div>
            <div v-if="!s.useDetermination && s.stats.san.current <= 0" class="row"><span class="error">Enlouquecendo</span>
              <label v-for="n in 3" :key="'m' + n" class="inline"><input type="checkbox" :disabled="!canEdit" :checked="s.madnessMarks >= n" @change="s.madnessMarks = s.madnessMarks >= n ? n - 1 : n" /></label></div>
          </div>
        </section>

        <section class="panel">
          <h3>Condições</h3>
          <div class="row" style="gap:.3rem">
            <span v-for="cond in s.conditions || []" :key="cond" class="tag accent">{{ cond }}
              <button v-if="canEdit" class="x" :aria-label="'Remover ' + cond" @click="toggleCondition(cond)">✕</button></span>
            <select v-if="canEdit" style="width:auto" @change="toggleCondition($event.target.value); $event.target.value = ''">
              <option value="">+ condição</option><option v-for="cd in CONDITIONS.filter((x) => !(s.conditions || []).includes(x))" :key="cd">{{ cd }}</option>
            </select>
          </div>
        </section>

        <section class="panel">
          <h3>Rolagem livre</h3>
          <form class="row" style="flex-wrap:nowrap" @submit.prevent="rollFree">
            <input v-model="freeFormula" placeholder="ex.: 2d6+FOR" aria-label="Fórmula" /><button class="btn primary">Rolar</button>
          </form>
        </section>
      </aside>

      <!-- Perícias (sempre à vista) -->
      <section class="panel skills">
        <h3>Perícias</h3>
        <table class="sk">
          <thead><tr><th>Perícia</th><th>Treino</th><th>Outros</th><th>Total</th><th></th></tr></thead>
          <tbody>
            <tr v-for="sk in SKILLS" :key="sk.key" :class="{ trained: s.skills[sk.key]?.training > 0 }">
              <td><span class="sk-name">{{ sk.label }}</span> <span class="muted small">{{ sk.attr.toUpperCase() }}</span></td>
              <td><select v-model.number="s.skills[sk.key].training" :disabled="!canEdit" :aria-label="'Treino em ' + sk.label">
                <option v-for="t in TRAINING" :key="t.value" :value="t.value">{{ t.label }}</option></select></td>
              <td><input type="number" v-model.number="s.skills[sk.key].bonus" :disabled="!canEdit" :aria-label="'Outros bônus em ' + sk.label" /></td>
              <td><strong>{{ skillBonus(s, sk.key) >= 0 ? '+' : '' }}{{ skillBonus(s, sk.key) }}</strong></td>
              <td><button class="btn small icon" :title="'Rolar ' + sk.label" :aria-label="'Rolar ' + sk.label" @click="rollSkill(sk)">🎲</button></td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Abas -->
      <section class="panel main">
        <nav class="tabs"><button v-for="[k, l] in tabs" :key="k" :class="{ active: tab === k }" @click="tab = k">{{ l }}</button></nav>

        <div v-if="tab === 'combate'" class="stack">
          <EntryList v-model="s.attacks" :fields="attackFields" :editable="canEdit" add-label="+ Ataque"
            :new-item="() => ({ skill: 'luta', bonus: 0, damage: '1d6', damageType: 'Impacto', critRange: 20, critMult: 2 })"
            :summary="(a) => `${a.damage} ${a.damageType || ''} · crít ${a.critRange}/x${a.critMult}`">
            <template #actions="{ item }"><button class="btn small primary" @click="rollAttack(item)">Atacar</button></template>
          </EntryList>
          <fieldset :disabled="!canEdit" class="grid two">
            <div><label>Resistências a dano</label><textarea v-model="s.resistances" /></div>
            <div><label>Proficiências</label><textarea v-model="s.proficiencies" /></div>
          </fieldset>
        </div>

        <div v-else-if="tab === 'habilidades'">
          <EntryList v-model="s.abilities" :fields="abilityFields" :editable="canEdit" add-label="+ Habilidade/poder"
            :summary="(a) => [a.source, a.cost ? `${a.cost} ${resKey.toUpperCase()}` : '', autoText(a)].filter(Boolean).join(' · ')">
            <template #actions="{ item }"><button v-if="item.cost && canEdit" class="btn small" @click="spend(item.cost, item.name)">Usar</button></template>
            <template #footer><button class="btn small" @click="openPicker('ability')">Do Compêndio/homebrew…</button></template>
          </EntryList>
        </div>

        <div v-else-if="tab === 'rituais'">
          <p class="small muted">DT dos rituais: {{ c.ritualDt }}</p>
          <EntryList v-model="s.rituals" :fields="ritualFields" :editable="canEdit" add-label="+ Ritual"
            :new-item="() => ({ element: s.affinity || 'Conhecimento', circle: 1, cost: 1 })"
            :summary="(r) => `${r.element} · ${r.circle}º círculo · ${r.cost} ${resKey.toUpperCase()}`">
            <template #actions="{ item }">
              <span class="dot" :style="{ background: ELEMENT_COLORS[item.element] }"></span>
              <button v-if="canEdit" class="btn small" @click="spend(item.cost, item.name)">Conjurar</button>
              <button v-if="item.damage" class="btn small" @click="doRoll(item.damage, item.name)">Rolar</button>
            </template>
            <template #footer><button class="btn small" @click="openPicker('ritual')">Do Compêndio/homebrew…</button></template>
          </EntryList>
        </div>

        <div v-else-if="tab === 'inventario'">
          <p class="small muted">Carga {{ c.load }}/{{ c.maxLoad }} <span v-if="c.overloaded" class="error">— sobrecarregado (−5 em Acrobacia, Crime e Furtividade; deslocamento reduzido)</span></p>
          <EntryList v-model="s.inventory" :fields="itemFields" :editable="canEdit" add-label="+ Item"
            :new-item="() => ({ category: '0', space: 1, quantity: 1, defense: 0, equipped: false })"
            :summary="(i) => `cat. ${i.category} · ${i.space} esp.${i.quantity > 1 ? ' · x' + i.quantity : ''}${i.equipped ? ' · equipado' : ''}`">
            <template #footer><button class="btn small" @click="openPicker('item')">Do Compêndio/homebrew…</button></template>
          </EntryList>
        </div>

        <div v-else-if="tab === 'descricao'">
          <fieldset :disabled="!canEdit" class="stack">
            <ImagePicker v-if="canEdit" v-model="s.imageUrl" label="Retrato" />
            <div><label>Aparência</label><textarea v-model="s.description.appearance" /></div>
            <div><label>Personalidade</label><textarea v-model="s.description.personality" /></div>
            <div><label>Histórico</label><textarea v-model="s.description.history" /></div>
            <div><label>Objetivo</label><textarea v-model="s.description.goal" /></div>
            <div><label>Anotações</label><textarea v-model="s.description.notes" style="min-height:160px" /></div>
          </fieldset>
        </div>

        <div v-else-if="tab === 'config'" class="stack">
          <fieldset :disabled="!canEdit" class="stack">
            <h3>Bônus manuais</h3>
            <p class="small muted">Use para poderes, itens ou regras que alteram os valores calculados.</p>
            <div class="grid form">
              <div v-for="[k, l] in [['pv', 'PV máx.'], ['pe', 'PE máx.'], ['san', 'SAN máx.'], ['pd', 'PD máx.'], ['defense', 'Defesa'], ['movement', 'Deslocamento'], ['load', 'Carga'], ['peTurn', 'PE por rodada'], ['ritualDt', 'DT de rituais']]" :key="k">
                <label>{{ l }}</label><input type="number" v-model.number="s.stats[k].bonus" />
              </div>
            </div>
            <template v-if="s.className === 'personalizada'">
              <h3>Valores da classe</h3>
              <div class="grid form">
                <div v-for="k in ['pv', 'pe', 'san', 'pd']" :key="k" class="row" style="flex-wrap:nowrap">
                  <div><label>{{ k.toUpperCase() }} inicial</label><input type="number" v-model.number="s.customClass[k + 'Base']" /></div>
                  <div><label>por nível</label><input type="number" v-model.number="s.customClass[k + 'Per']" /></div>
                </div>
              </div>
              <p class="small muted">PV e PE somam o atributo (VIG/PRE) automaticamente, como nas classes do livro.</p>
            </template>
            <h3>Regras e permissões</h3>
            <label class="inline"><input type="checkbox" v-model="s.useDetermination" /> Usar Determinação (PD) no lugar de PE e SAN</label>
            <label class="inline"><input type="checkbox" v-model="s.gmCanEdit" /> Mestre da campanha pode editar esta ficha</label>
            <label class="inline"><input type="checkbox" v-model="s.shareStream" /> Permitir overlay de live (qualquer pessoa com o link vê a ficha)</label>
            <div v-if="isOwner"><label>Campanha</label>
              <select v-model="s.campaignId"><option :value="null">Nenhuma</option>
                <option v-for="cp in myCampaigns.data.value" :key="cp.id" :value="cp.id">{{ cp.name }}</option></select></div>
          </fieldset>
          <h3>Overlays para OBS</h3>
          <p class="small muted">No OBS: Fontes → Navegador → cole o link. Fundo transparente.</p>
          <div v-for="[k, l] in [['', 'Ficha resumida'], ['/pv', 'Barra de PV'], ['/pe', 'Barra de PE'], ['/san', 'Barra de SAN'], ['/pd', 'Barra de PD']]" :key="k" class="row" style="flex-wrap:nowrap">
            <input readonly :value="liveBase + k" :aria-label="l" /><button class="btn small" @click="copy(liveBase + k)">Copiar</button>
            <a class="btn small" :href="liveBase + k" target="_blank">Abrir</a>
          </div>
          <p v-if="!s.shareStream" class="small error">O overlay só funciona com "Permitir overlay de live" marcado.</p>
        </div>

        <div v-else-if="tab === 'log' && s.campaignId">
          <CampaignLog :campaign-id="s.campaignId" :author="author" :character-id="id" :attrs="s.attributes" />
        </div>
      </section>
    </div>

    <ModalBox v-if="levelUp && canEdit" :title="`NEX ${levelUp.from}% → ${levelUp.to}%`" @close="levelUp = null">
      <div class="stack">
        <p class="small">
          Atualizado:
          <span v-for="(d, k) in levelUp.gains" :key="k" class="tag">+{{ d }} {{ k.toUpperCase() }}</span>
          <span v-if="levelUp.ritualDt" class="tag">+{{ levelUp.ritualDt }} DT de rituais</span>
          <span v-if="levelUp.peTurn" class="tag">+{{ levelUp.peTurn }} {{ resKey.toUpperCase() }}/rodada</span>
        </p>
        <p v-if="!compendium.allowed.value" class="small muted">Com o Compêndio liberado para você, aqui aparecem também as habilidades que este NEX dá.</p>
        <div v-for="st in levelSteps" :key="st.nex" class="lvl">
          <div><strong>NEX {{ st.nex }}%</strong> <span v-if="st.text">— {{ st.text }}</span></div>
          <div v-for="t in st.trail" :key="t.item.id" class="row between small">
            <span>{{ t.item.name }}</span>
            <span v-if="t.has" class="muted">já na ficha</span>
            <button v-else class="btn small primary" @click="addTrail(t.item); t.has = true">Adicionar</button>
          </div>
          <p v-if="/trilha/i.test(st.text) && !st.trail.length && compendium.allowed.value" class="small muted">Escolha a trilha no campo "Trilha" para eu achar a habilidade.</p>
          <div class="row small" style="gap:.3rem">
            <button v-if="st.classPower" class="btn small" @click="openPicker('ability', 'Poder de ' + cls.label)">Escolher poder de {{ cls.label.toLowerCase() }}</button>
            <button v-if="st.ritual" class="btn small" @click="openPicker('ritual')">Escolher ritual</button>
            <span v-if="st.reminders" class="muted">Ajuste na ficha: atributos ou treino de perícias.</span>
          </div>
        </div>
      </div>
    </ModalBox>

    <ModalBox v-if="hbType" title="Adicionar do Compêndio ou homebrew" @close="hbType = null">
      <input v-model="hbQ" placeholder="Buscar" aria-label="Buscar" style="margin-bottom:.6rem" />
      <p v-if="!hbOptions.length" class="muted">Nada encontrado. Crie em <router-link to="/homebrews">Homebrew</router-link>.</p>
      <div v-for="h in hbOptions.slice(0, 150)" :key="h.id" class="row between hb">
        <div>
          <strong>{{ h.name }}</strong>
          <span class="small muted"> · {{ h.compendium ? (h.data?.source || h.data?.kind || 'Livro') : `por ${h.authorName}` }}</span>
        </div>
        <div class="row" style="gap:.3rem;flex-shrink:0">
          <button v-if="isWeapon(h)" class="btn small" @click="insertHomebrew(h, true)">Ataque</button>
          <button class="btn small primary" @click="insertHomebrew(h)">Adicionar</button>
        </div>
      </div>
    </ModalBox>
  </div>
</template>

<style scoped>
.head { display: flex; gap: 1rem; align-items: flex-start; }
.portrait { width: 130px; height: 130px; border-radius: 12px; background: var(--bg2) center/cover no-repeat; border: 1px solid var(--line); flex-shrink: 0; display: grid; place-items: center; font-size: 2.5rem; color: var(--muted); }
.name { font-size: 1.5rem; font-weight: 700; background: transparent; border-color: transparent; padding-left: 0; max-width: 480px; }
.name:hover { border-color: var(--line); }
fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
.layout { display: grid; grid-template-columns: 300px minmax(380px, 430px) minmax(0, 1fr); grid-template-areas: 'aside skills main'; gap: 1rem; margin-top: 1rem; align-items: start; }
.layout > aside { grid-area: aside; }
.layout > .skills { grid-area: skills; }
.layout > .main { grid-area: main; }
.main, aside, .skills { min-width: 0; }
.layout > .panel { margin-top: 0; }
.skills h3 { margin-top: 0; }
.sk th, .sk td { padding: .2rem .25rem; }
.sk td:first-child { white-space: nowrap; }
.sk select { width: 100%; min-width: 0; font-size: .85rem; }
.sk input { width: 3.2rem; }
.sk td:last-child { width: 1%; }
.lvl { border-top: 1px solid var(--line); padding-top: .5rem; }
.lvl > * + * { margin-top: .35rem; }
.table-wrap { overflow-x: auto; }
.attrs { display: flex; justify-content: space-between; gap: .3rem; }
.attr { display: flex; flex-direction: column; align-items: center; gap: .15rem; }
.attr-roll { width: 52px; height: 52px; border-radius: 50%; border: 2px solid var(--accent2); background: var(--bg2); color: var(--text); font-size: 1.4rem; font-weight: 700; cursor: pointer; }
.attr-roll:hover { background: var(--accent2); }
.attr-in { width: 3.2rem; padding: .1rem .2rem; text-align: center; font-size: .85rem; }
.derived { grid-template-columns: 1fr 1fr; gap: .3rem .8rem; }
.derived div { display: flex; justify-content: space-between; border-bottom: 1px dashed var(--line); }
tr.trained .sk-name { color: var(--accent); font-weight: 600; }
td select, td input { padding: .15rem .3rem; }
.x { background: none; border: 0; color: var(--muted); cursor: pointer; padding: 0 0 0 .2rem; }
.dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
.hb { padding: .4rem 0; border-bottom: 1px solid var(--line); flex-wrap: nowrap; gap: .5rem; }
.hb > div:first-child { min-width: 0; }
@media (max-width: 1240px) {
  .layout { grid-template-columns: 300px minmax(0, 1fr); grid-template-areas: 'aside skills' 'main main'; }
}
@media (max-width: 800px) {
  .layout { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'aside' 'skills' 'main'; }
  .head { flex-direction: column; }
}
</style>
