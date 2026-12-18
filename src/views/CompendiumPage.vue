<script setup>
import { computed, ref, watch } from 'vue'
import { useAuth } from '../composables/useAuth.js'
import { useList } from '../composables/useLive.js'
import { useCompendium, CP_TYPES, GROUP_LIMIT } from '../composables/useCompendium.js'
import { backend } from '../backend/index.js'
import { ELEMENTS, ELEMENT_COLORS } from '../game/rules.js'
import { SHEET_TARGET, toSheetEntry, weaponAttack, isWeapon } from '../lib/compendium.js'
import { toast, toastError } from '../composables/useToast.js'
import CreatureCard from '../components/CreatureCard.vue'
import ModalBox from '../components/ModalBox.vue'

const { user } = useAuth()
const cp = useCompendium()
const { items, group, status, allowed, isAdmin } = cp

const type = ref('ritual')
const q = ref('')
const element = ref('')
const circle = ref('')
const maxVd = ref('')
const source = ref('')
const kind = ref('')
watch(type, () => { q.value = ''; element.value = ''; circle.value = ''; maxVd.value = ''; source.value = ''; kind.value = '' })

const counts = computed(() => Object.fromEntries(Object.keys(CP_TYPES).map((k) => [k, items.value.filter((i) => i.type === k).length])))
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const ofType = computed(() => items.value.filter((i) => i.type === type.value))
const sources = computed(() => [...new Set(ofType.value.map((i) => i.data?.source).filter(Boolean))].sort())
const kinds = computed(() => [...new Set(ofType.value.map((i) => i.data?.kind).filter(Boolean))].sort())
const list = computed(() => {
  const term = norm(q.value)
  return ofType.value
    .filter((i) => !term || norm(i.name).includes(term) || norm(i.data?.description).includes(term))
    .filter((i) => !element.value || norm(i.data?.element) === norm(element.value))
    .filter((i) => !circle.value || Number(i.data?.circle) === Number(circle.value))
    .filter((i) => maxVd.value === '' || (Number(i.data?.vd) || 0) <= Number(maxVd.value))
    .filter((i) => !source.value || i.data?.source === source.value)
    .filter((i) => !kind.value || i.data?.kind === kind.value)
    .sort((a, b) => (type.value === 'creature' ? (Number(a.data?.vd) || 0) - (Number(b.data?.vd) || 0) : 0)
      || (type.value === 'ritual' ? (Number(a.data?.circle) || 0) - (Number(b.data?.circle) || 0) : 0)
      || a.name.localeCompare(b.name))
})

function summary(i) {
  const d = i.data || {}
  if (i.type === 'ritual') return `${d.element} · ${d.circle}º círculo · ${d.execution}`
  if (i.type === 'creature') return `${d.element || 'Sem elemento'} · VD ${d.vd} · PV ${d.pv}`
  if (i.type === 'ability') return d.source
  if (i.type === 'item') return [d.kind, `categoria ${d.category}`, d.damage ? `dano ${d.damage}` : ''].filter(Boolean).join(' · ')
  if (i.type === 'origin') return (d.skills || []).join(', ')
  if (i.type === 'class') return d.pv
  if (i.type === 'skill') return [d.attribute, d.onlyTrained ? 'só treinada' : '', d.loadPenalty ? 'penalidade de carga' : ''].filter(Boolean).join(' · ')
  return ''
}

const open = ref(null)

// --- Adicionar à ficha
const myChars = useList(() => (user.value && allowed.value ? { col: 'characters', where: [['uid', '==', user.value.uid]] } : null))
const targetChar = ref('')
watch(() => myChars.data.value, (l) => { if (!targetChar.value && l.length) targetChar.value = l[0].id })
async function addToSheet(i, asAttack = false) {
  if (!targetChar.value) return toast('Crie um agente primeiro.')
  const field = asAttack ? 'attacks' : SHEET_TARGET[i.type]
  const entry = asAttack ? weaponAttack(i) : toSheetEntry(i)
  try {
    await backend.update(`characters/${targetChar.value}`, { [field]: backend.arrayUnion(entry) })
    const nome = myChars.data.value.find((c) => c.id === targetChar.value)?.name || 'agente'
    toast(`"${i.name}" adicionado ${asAttack ? 'aos ataques' : 'à ficha'} de ${nome}.`)
  } catch (e) { toastError(e) }
}

// --- Grupo (só o administrador mexe)
const showGroup = ref(false)
const names = ref({})
const users = ref([])
const userQ = ref('')
watch([showGroup, () => group.value?.members], async ([show]) => {
  if (!show) return
  try {
    users.value = await backend.list('users', {})
    names.value = Object.fromEntries(users.value.map((u) => [u.id, u.displayName || 'Sem nome']))
  } catch (e) { toastError(e) }
})
const members = computed(() => group.value?.members || [])
const candidates = computed(() => users.value
  .filter((u) => !members.value.includes(u.id))
  .filter((u) => !userQ.value || norm(u.displayName).includes(norm(userQ.value)))
  .slice(0, 20))
async function addMember(id) {
  if (members.value.length >= GROUP_LIMIT) return toast(`O grupo já tem ${GROUP_LIMIT} pessoas.`)
  try { await cp.setMembers([...members.value, id]) } catch (e) { toastError(e) }
}
async function removeMember(id) {
  if (!confirm(`Tirar ${names.value[id] || 'essa pessoa'} do grupo do Compêndio?`)) return
  try { await cp.setMembers(members.value.filter((m) => m !== id)) } catch (e) { toastError(e) }
}
function copyUid() {
  navigator.clipboard?.writeText(user.value.uid).then(() => toast('Código copiado.'), () => {})
}
</script>

<template>
  <div class="row between">
    <h1>Compêndio</h1>
    <button v-if="isAdmin" class="btn" @click="showGroup = !showGroup">Grupo ({{ members.length }}/{{ GROUP_LIMIT }})</button>
  </div>
  <p class="small muted notice">Este é um conteúdo não oficial, publicado sob a Licença da Comunidade de Ordem Paranormal. Uso caseiro: só o grupo fechado (até {{ GROUP_LIMIT }} pessoas) consegue ver o conteúdo do livro.</p>

  <p v-if="status === 'loading' || status === 'idle'" class="muted">Carregando…</p>

  <div v-else-if="status === 'error'" class="panel">
    <p>Não consegui abrir o Compêndio. Tente recarregar a página.</p>
  </div>

  <div v-else-if="!allowed" class="panel stack">
    <template v-if="!group">
      <h3>O Compêndio ainda não foi importado</h3>
      <p class="muted">Quem cuida do site precisa rodar, no Cloud Shell, dentro da pasta do projeto:</p>
      <pre class="code">git pull && bash scripts/importar-compendio.sh</pre>
    </template>
    <template v-else>
      <h3>Você ainda não está no grupo</h3>
      <p class="muted">O conteúdo do livro fica só para um grupo fechado de até {{ GROUP_LIMIT }} pessoas. Peça para o administrador do grupo te adicionar. Depois, recarregue esta página.</p>
    </template>
    <p class="small">Seu código: <code>{{ user.uid }}</code> <button class="btn small" @click="copyUid">Copiar</button></p>
  </div>

  <template v-else>
    <div v-if="isAdmin && showGroup" class="panel stack" style="margin-bottom:1rem">
      <h3>Quem pode ver o Compêndio ({{ members.length }}/{{ GROUP_LIMIT }})</h3>
      <div v-for="m in members" :key="m" class="row between line">
        <span>{{ names[m] || m }} <span v-if="group.admins?.includes(m)" class="tag accent">administrador</span></span>
        <button v-if="m !== user.uid" class="btn small danger" @click="removeMember(m)">Tirar</button>
      </div>
      <template v-if="members.length < GROUP_LIMIT">
        <p class="small muted">Para aparecer aqui, a pessoa precisa ter entrado no site pelo menos uma vez.</p>
        <input v-model="userQ" placeholder="Buscar pessoa pelo nome" aria-label="Buscar pessoa" style="max-width:320px" />
        <div v-for="u in candidates" :key="u.id" class="row between line">
          <span>{{ u.displayName || 'Sem nome' }} <span class="small muted">{{ u.id.slice(0, 6) }}…</span></span>
          <button class="btn small primary" @click="addMember(u.id)">Adicionar</button>
        </div>
        <p v-if="!candidates.length" class="small muted">Ninguém encontrado.</p>
      </template>
      <p v-else class="small muted">O grupo está cheio. Tire alguém para adicionar outra pessoa.</p>
    </div>

    <nav class="tabs">
      <button v-for="(t, k) in CP_TYPES" :key="k" :class="{ active: type === k }" @click="type = k">{{ t.label }} <span class="small muted">{{ counts[k] }}</span></button>
    </nav>

    <div class="row filters">
      <input v-model="q" placeholder="Buscar no nome ou no texto" aria-label="Buscar" style="width:240px" />
      <select v-if="type === 'ritual' || type === 'creature'" v-model="element" style="width:auto" aria-label="Elemento">
        <option value="">Todos os elementos</option><option v-for="e in [...ELEMENTS, 'Varia']" :key="e">{{ e }}</option>
      </select>
      <select v-if="type === 'ritual'" v-model="circle" style="width:auto" aria-label="Círculo">
        <option value="">Todos os círculos</option><option v-for="c in [1, 2, 3, 4]" :key="c" :value="c">{{ c }}º círculo</option>
      </select>
      <label v-if="type === 'creature'" class="inline">VD até <input v-model="maxVd" type="number" style="width:5rem" /></label>
      <select v-if="type === 'ability'" v-model="source" style="width:auto;max-width:280px" aria-label="Tipo">
        <option value="">Todos os tipos</option><option v-for="s in sources" :key="s">{{ s }}</option>
      </select>
      <select v-if="type === 'item'" v-model="kind" style="width:auto" aria-label="Tipo de item">
        <option value="">Todos os tipos</option><option v-for="s in kinds" :key="s">{{ s }}</option>
      </select>
      <label v-if="['ritual', 'item', 'ability'].includes(type) && myChars.data.value.length" class="inline" style="margin-left:auto">
        Adicionar em
        <select v-model="targetChar" style="width:auto" aria-label="Agente"><option v-for="c in myChars.data.value" :key="c.id" :value="c.id">{{ c.name }}</option></select>
      </label>
    </div>

    <p v-if="!items.length" class="muted">O Compêndio está vazio. Rode o script de importação de novo.</p>
    <p v-else-if="!list.length" class="muted">Nada encontrado.</p>
    <div v-else class="panel">
      <div v-for="i in list" :key="i.id" class="row between line">
        <button type="button" class="linkish name" @click="open = i">
          <strong>{{ i.name }}</strong>
          <span class="small muted">{{ summary(i) }}</span>
        </button>
        <div v-if="SHEET_TARGET[i.type] && myChars.data.value.length" class="row" style="gap:.3rem">
          <button v-if="isWeapon(i)" class="btn small" @click="addToSheet(i, true)">+ Ataque</button>
          <button class="btn small" @click="addToSheet(i)">+ Ficha</button>
        </div>
      </div>
    </div>
  </template>

  <ModalBox v-if="open" :title="open.name" @close="open = null">
    <CreatureCard v-if="open.type === 'creature'" :creature="open" />
    <div v-else class="stack detail">
      <div class="row small" style="gap:.3rem;flex-wrap:wrap">
        <span class="tag accent">{{ CP_TYPES[open.type].one }}</span>
        <template v-if="open.type === 'ritual'">
          <span class="tag" :style="{ borderColor: ELEMENT_COLORS[open.data.element] }">{{ open.data.element }}</span>
          <span class="tag">{{ open.data.circle }}º círculo · {{ open.data.cost }} PE</span>
        </template>
        <span v-if="open.data.source" class="tag">{{ open.data.source }}</span>
        <span v-if="open.data.kind" class="tag">{{ open.data.kind }}</span>
        <span v-if="open.type === 'item'" class="tag">Categoria {{ open.data.category }} · {{ open.data.space }} espaço(s)</span>
        <span v-if="open.type === 'skill'" class="tag">{{ open.data.attribute }}</span>
      </div>

      <dl v-if="open.type === 'ritual'" class="facts">
        <template v-for="[k, l] in [['execution', 'Execução'], ['range', 'Alcance'], ['target', 'Alvo/área'], ['duration', 'Duração'], ['resistance', 'Resistência'], ['damage', 'Rolagem'], ['discente', 'Discente'], ['verdadeiro', 'Verdadeiro']]" :key="k">
          <template v-if="open.data[k]"><dt>{{ l }}</dt><dd>{{ open.data[k] }}</dd></template>
        </template>
      </dl>
      <dl v-if="open.type === 'class'" class="facts">
        <dt>PV</dt><dd>{{ open.data.pv }}</dd><dt>PE</dt><dd>{{ open.data.pe }}</dd><dt>Sanidade</dt><dd>{{ open.data.san }}</dd>
        <template v-if="open.data.pd"><dt>Determinação</dt><dd>{{ open.data.pd }}</dd></template>
        <dt>Perícias</dt><dd>{{ open.data.trainedSkills }}</dd><dt>Proficiências</dt><dd>{{ open.data.proficiencies }}</dd>
      </dl>
      <dl v-if="open.type === 'origin'" class="facts">
        <dt>Perícias</dt><dd>{{ (open.data.skills || []).join(', ') }}</dd>
        <dt>Poder</dt><dd><strong>{{ open.data.power?.name }}.</strong> {{ open.data.power?.description }}</dd>
      </dl>
      <p v-if="open.data.prerequisites" class="small"><strong>Pré-requisito:</strong> {{ open.data.prerequisites }}</p>

      <p v-if="open.type === 'class'" class="text">{{ open.data.summary }}</p>
      <p class="text">{{ open.data.description }}</p>

      <template v-if="open.type === 'class'">
        <h3>Progressão</h3>
        <ul class="small"><li v-for="t in open.data.table" :key="t">{{ t }}</li></ul>
        <h3>Trilhas</h3>
        <div v-for="t in open.data.paths" :key="t.name"><strong>{{ t.name }}.</strong> <span class="text">{{ t.description }}</span></div>
        <p class="small muted">As habilidades de classe, os poderes e as habilidades de trilha estão na aba "Habilidades e poderes".</p>
      </template>

      <div v-if="SHEET_TARGET[open.type] && myChars.data.value.length" class="row end">
        <button v-if="isWeapon(open)" class="btn" @click="addToSheet(open, true)">Adicionar como ataque</button>
        <button class="btn primary" @click="addToSheet(open)">Adicionar à ficha</button>
      </div>
    </div>
  </ModalBox>
</template>

<style scoped>
.notice { margin-top: -.4rem; }
.filters { margin-bottom: 1rem; flex-wrap: wrap; }
.line { padding: .45rem 0; border-bottom: 1px solid var(--line); gap: .5rem; }
.line:last-child { border: 0; }
.name { color: var(--text); text-align: left; display: flex; flex-direction: column; align-items: flex-start; gap: .1rem; min-width: 0; }
.code { background: var(--bg2); padding: .6rem .8rem; border-radius: 8px; overflow-x: auto; }
.text { white-space: pre-wrap; margin: 0; }
.facts { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: .25rem .8rem; margin: 0; }
.facts dt { color: var(--muted); }
.facts dd { margin: 0; }
.detail h3 { margin: .5rem 0 0; }
</style>
