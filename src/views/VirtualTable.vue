<script setup>
import { computed, ref, reactive, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'
import { useDoc, useList } from '../composables/useLive.js'
import { backend } from '../backend/index.js'
import { computeStats, normalizeSheet } from '../game/rules.js'
import { uploadImage } from '../lib/image.js'
import CampaignLog from '../components/CampaignLog.vue'
import { toast, toastError } from '../composables/useToast.js'
import { useCompendium } from '../composables/useCompendium.js'

const route = useRoute()
const { user } = useAuth()
const id = route.params.id
const { data: camp, loading } = useDoc(`campaigns/${id}`)
const isGm = computed(() => camp.value?.gmUid === user.value.uid)
const isMember = computed(() => camp.value?.members?.includes(user.value.uid))
const scenes = useList(() => (isMember.value ? { col: `campaigns/${id}/board` } : null))
const sortedScenes = computed(() => [...scenes.data.value].sort((a, b) => (a.order || 0) - (b.order || 0)))

// Cena: o mestre define a cena ativa (todos veem); o mestre pode espiar outra sem mudar a dos jogadores.
const peek = ref(null)
const sceneId = computed(() => (isGm.value && peek.value) || camp.value?.activeScene || sortedScenes.value[0]?.id || null)
const scene = computed(() => scenes.data.value.find((s) => s.id === sceneId.value) || null)
const tokens = useList(() => (isMember.value && sceneId.value ? { col: `campaigns/${id}/tokens`, where: [['sceneId', '==', sceneId.value]] } : null))
const visibleTokens = computed(() => tokens.data.value.filter((t) => isGm.value || !t.hidden))
const chars = useList(() => (isMember.value ? { col: 'characters', where: [['campaignId', '==', id]] } : null))
const charById = computed(() => Object.fromEntries(chars.data.value.map((c) => { const s = normalizeSheet(c); return [c.id, { ...s, calc: computeStats(s) }] })))
const creatures = useList(() => (isGm.value ? { col: 'homebrew', where: [['type', '==', 'creature'], ['uid', '==', user.value.uid]] } : null))
const pubCreatures = useList(() => (isGm.value ? { col: 'homebrew', where: [['type', '==', 'creature'], ['public', '==', true]] } : null))
const compendium = useCompendium()
const creatureQ = ref('')
const shownCreatures = computed(() => allCreatures.value.filter((c) => c.name.toLowerCase().includes(creatureQ.value.toLowerCase())).slice(0, 40))
const allCreatures = computed(() => { const m = new Map(); [...creatures.data.value, ...pubCreatures.data.value, ...(isGm.value ? compendium.byType('creature') : [])].forEach((c) => m.set(c.id, c)); return [...m.values()] })

const CELL = 60
const METERS = 1.5
const cols = computed(() => scene.value?.cols || 20)
const rows = computed(() => scene.value?.rows || 14)

// --- Câmera (pan/zoom)
const view = reactive({ x: 20, y: 20, zoom: 1 })
const viewport = ref(null)
function onWheel(e) {
  e.preventDefault()
  const rect = viewport.value.getBoundingClientRect()
  const mx = e.clientX - rect.left, my = e.clientY - rect.top
  const z = Math.min(3, Math.max(0.25, view.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)))
  view.x = mx - ((mx - view.x) * z) / view.zoom
  view.y = my - ((my - view.y) * z) / view.zoom
  view.zoom = z
}
function zoomBy(f) { view.zoom = Math.min(3, Math.max(0.25, view.zoom * f)) }
function fit() {
  const r = viewport.value?.getBoundingClientRect()
  if (!r) return
  view.zoom = Math.min(r.width / (cols.value * CELL), r.height / (rows.value * CELL), 1.5) * 0.95
  view.x = (r.width - cols.value * CELL * view.zoom) / 2
  view.y = (r.height - rows.value * CELL * view.zoom) / 2
}
watch(() => scene.value?.id, () => setTimeout(fit, 30))

// --- Arrastar
const drag = ref(null) // { kind: 'pan'|'token', ... }
const selected = ref(null)
const canMove = (t) => isGm.value || t.ownerUid === user.value.uid
function startPan(e) {
  if (e.button !== 0 && e.button !== 1) return
  selected.value = null
  drag.value = { kind: 'pan', sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y }
}
function startToken(e, t) {
  e.stopPropagation()
  selected.value = t.id
  if (!canMove(t)) return
  drag.value = { kind: 'token', id: t.id, sx: e.clientX, sy: e.clientY, ox: t.x, oy: t.y, x: t.x, y: t.y }
}
function onMove(e) {
  const d = drag.value
  if (!d) return
  if (d.kind === 'pan') { view.x = d.ox + e.clientX - d.sx; view.y = d.oy + e.clientY - d.sy }
  else { d.x = d.ox + (e.clientX - d.sx) / view.zoom / CELL; d.y = d.oy + (e.clientY - d.sy) / view.zoom / CELL }
}
async function onUp() {
  const d = drag.value
  drag.value = null
  if (d?.kind !== 'token') return
  const t = tokens.data.value.find((x) => x.id === d.id)
  const size = t?.size || 1
  const x = Math.max(0, Math.min(cols.value - size, Math.round(d.x)))
  const y = Math.max(0, Math.min(rows.value - size, Math.round(d.y)))
  if (t && (x !== t.x || y !== t.y)) {
    try { await backend.update(`campaigns/${id}/tokens/${d.id}`, { x, y }) } catch (e) { toastError(e) }
  }
}
const pos = (t) => (drag.value?.kind === 'token' && drag.value.id === t.id ? { x: drag.value.x, y: drag.value.y } : { x: t.x, y: t.y })
const dragDistance = computed(() => {
  const d = drag.value
  if (d?.kind !== 'token') return null
  const cells = Math.max(Math.abs(Math.round(d.x) - d.ox), Math.abs(Math.round(d.y) - d.oy))
  return `${cells} q · ${(cells * METERS).toLocaleString('pt-BR')} m`
})
onMounted(() => { window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp) })
onUnmounted(() => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp) })

// --- Cenas (mestre)
async function newScene() {
  const name = prompt('Nome da cena', `Cena ${sortedScenes.value.length + 1}`)
  if (!name) return
  try {
    const sid = await backend.create(`campaigns/${id}/board`, { name, backgroundUrl: '', cols: 20, rows: 14, grid: true, order: sortedScenes.value.length, createdAt: backend.now() })
    if (!camp.value.activeScene) await backend.update(`campaigns/${id}`, { activeScene: sid })
    peek.value = sid
  } catch (e) { toastError(e) }
}
const updScene = (patch) => backend.update(`campaigns/${id}/board/${scene.value.id}`, patch).catch(toastError)
async function showToPlayers() { await backend.update(`campaigns/${id}`, { activeScene: scene.value.id }).catch(toastError); peek.value = null; toast('Cena mostrada para todos.') }
async function deleteScene() {
  if (!confirm(`Apagar a cena "${scene.value.name}" e os tokens dela?`)) return
  const sid = scene.value.id
  try {
    await backend.removeMany(tokens.data.value.map((t) => `campaigns/${id}/tokens/${t.id}`))
    await backend.remove(`campaigns/${id}/board/${sid}`)
    if (camp.value.activeScene === sid) await backend.update(`campaigns/${id}`, { activeScene: null })
    peek.value = null
  } catch (e) { toastError(e) }
}
async function setBackground(e) {
  const f = e.target.files?.[0]
  if (!f) return
  try { await updScene({ backgroundUrl: await uploadImage(f, { maxSize: 1600 }) }) } catch (err) { toastError(err) } finally { e.target.value = '' }
}

// --- Tokens
const free = () => {
  const used = new Set(tokens.data.value.map((t) => `${t.x},${t.y}`))
  for (let y = 0; y < rows.value; y++) for (let x = 0; x < cols.value; x++) if (!used.has(`${x},${y}`)) return { x, y }
  return { x: 0, y: 0 }
}
async function addToken(data) {
  if (!scene.value) return toast({ type: 'error', text: 'Crie uma cena primeiro.' })
  try { await backend.create(`campaigns/${id}/tokens`, { sceneId: scene.value.id, size: 1, color: '#b98cff', hidden: false, ...free(), ...data, createdAt: backend.now() }) } catch (e) { toastError(e) }
}
const myChars = computed(() => chars.data.value.filter((c) => isGm.value || c.uid === user.value.uid))
const addChar = (c) => addToken({ name: c.name, imageUrl: c.imageUrl || '', characterId: c.id, ownerUid: c.uid, color: '#4a8ee6' })
const addCreature = (cr) => addToken({ name: cr.name, imageUrl: cr.data?.imageUrl || '', ownerUid: user.value.uid, color: '#d64545', hidden: true, size: 1 })
const custom = reactive({ name: '', imageUrl: '' })
async function addCustom() {
  if (!custom.name.trim()) return
  await addToken({ name: custom.name.trim(), imageUrl: custom.imageUrl, ownerUid: user.value.uid })
  custom.name = ''; custom.imageUrl = ''
}
async function customImage(e) {
  const f = e.target.files?.[0]
  if (!f) return
  try { custom.imageUrl = await uploadImage(f, { maxSize: 256 }) } catch (err) { toastError(err) } finally { e.target.value = '' }
}
const sel = computed(() => tokens.data.value.find((t) => t.id === selected.value) || null)
const updToken = (patch) => backend.update(`campaigns/${id}/tokens/${sel.value.id}`, patch).catch(toastError)
async function removeToken() { await backend.remove(`campaigns/${id}/tokens/${sel.value.id}`).catch(toastError); selected.value = null }
function onKey(e) {
  if (!sel.value || !canMove(sel.value) || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return
  const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]
  if (d) { e.preventDefault(); updToken({ x: Math.max(0, Math.min(cols.value - 1, sel.value.x + d[0])), y: Math.max(0, Math.min(rows.value - 1, sel.value.y + d[1])) }) }
  if (e.key === 'Delete' && isGm.value) removeToken()
}
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))

const panel = ref('tokens')
const tokenHp = (t) => {
  const c = t.characterId && charById.value[t.characterId]
  if (!c) return null
  return Math.max(0, Math.min(100, (c.stats.pv.current / Math.max(1, c.calc.pv)) * 100))
}
</script>

<template>
  <p v-if="loading" class="muted" style="padding:1rem">Carregando…</p>
  <p v-else-if="!isMember" class="error" style="padding:1rem">Você não participa desta campanha.</p>
  <div v-else class="vtt">
    <header class="topbar row between">
      <div class="row">
        <router-link class="btn small" :to="`/campanha/${id}`">← {{ camp.name }}</router-link>
        <template v-if="isGm">
          <select :value="sceneId" style="width:auto" aria-label="Cena" @change="peek = $event.target.value">
            <option v-for="s in sortedScenes" :key="s.id" :value="s.id">{{ s.name }}{{ s.id === camp.activeScene ? ' (ativa)' : '' }}</option>
          </select>
          <button class="btn small" @click="newScene">+ Cena</button>
          <button v-if="scene && scene.id !== camp.activeScene" class="btn small primary" @click="showToPlayers">Mostrar aos jogadores</button>
        </template>
        <strong v-else-if="scene">{{ scene.name }}</strong>
      </div>
      <div class="row">
        <span v-if="dragDistance" class="tag accent">{{ dragDistance }}</span>
        <button class="btn small" @click="zoomBy(1 / 1.2)">−</button>
        <span class="small">{{ Math.round(view.zoom * 100) }}%</span>
        <button class="btn small" @click="zoomBy(1.2)">+</button>
        <button class="btn small" @click="fit">Ajustar</button>
      </div>
    </header>

    <div class="body">
      <div ref="viewport" class="viewport" @wheel="onWheel" @pointerdown="startPan" :class="{ grabbing: drag?.kind === 'pan' }">
        <div v-if="!scene" class="empty muted">{{ isGm ? 'Crie uma cena para começar (botão "+ Cena").' : 'O mestre ainda não abriu nenhuma cena.' }}</div>
        <div v-else class="stage" :style="{
          width: cols * CELL + 'px', height: rows * CELL + 'px',
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,
          backgroundImage: scene.backgroundUrl ? `url(${$img(scene.backgroundUrl)})` : 'none',
        }">
          <div v-if="scene.grid !== false" class="grid-overlay" :style="{ backgroundSize: `${CELL}px ${CELL}px` }"></div>
          <div v-for="t in visibleTokens" :key="t.id" class="token"
            :class="{ sel: selected === t.id, hidden: t.hidden, movable: canMove(t) }"
            :style="{ left: pos(t).x * CELL + 'px', top: pos(t).y * CELL + 'px', width: (t.size || 1) * CELL + 'px', height: (t.size || 1) * CELL + 'px', '--c': t.color || '#b98cff' }"
            :title="t.name" @pointerdown="startToken($event, t)">
            <div class="img" :style="t.imageUrl ? { backgroundImage: `url(${$img(t.imageUrl)})` } : {}">{{ t.imageUrl ? '' : (t.name || '?').slice(0, 2) }}</div>
            <div v-if="tokenHp(t) != null" class="hp"><div :style="{ width: tokenHp(t) + '%' }"></div></div>
            <div class="label">{{ t.name }}</div>
          </div>
        </div>
      </div>

      <aside class="side">
        <nav class="tabs"><button :class="{ active: panel === 'tokens' }" @click="panel = 'tokens'">Tokens</button>
          <button v-if="isGm" :class="{ active: panel === 'cena' }" @click="panel = 'cena'">Cena</button>
          <button :class="{ active: panel === 'log' }" @click="panel = 'log'">Log</button></nav>

        <div v-if="panel === 'tokens'" class="stack">
          <div v-if="sel" class="panel stack">
            <div class="row between"><strong>{{ sel.name }}</strong><button class="btn small ghost" @click="selected = null">✕</button></div>
            <template v-if="canMove(sel)">
              <div><label>Nome</label><input :value="sel.name" @change="updToken({ name: $event.target.value })" /></div>
              <div class="row" style="flex-wrap:nowrap">
                <div><label>Tamanho</label><select :value="sel.size || 1" @change="updToken({ size: Number($event.target.value) })"><option v-for="n in [1, 2, 3, 4]" :key="n" :value="n">{{ n }}×{{ n }}</option></select></div>
                <div><label>Cor</label><input type="color" :value="sel.color || '#b98cff'" @change="updToken({ color: $event.target.value })" /></div>
              </div>
              <label v-if="isGm" class="inline"><input type="checkbox" :checked="sel.hidden" @change="updToken({ hidden: $event.target.checked })" /> Oculto dos jogadores</label>
              <p class="small muted">Arraste no mapa ou use as setas do teclado.</p>
              <button class="btn small danger" @click="removeToken">Remover token</button>
            </template>
            <router-link v-if="sel.characterId" class="btn small" :to="`/agente/${sel.characterId}`" target="_blank">Abrir ficha</router-link>
          </div>
          <div class="panel">
            <h3>Agentes</h3>
            <p v-if="!myChars.length" class="small muted">Nenhum agente {{ isGm ? 'na campanha' : 'seu na campanha' }}.</p>
            <div class="row" style="gap:.3rem"><button v-for="c in myChars" :key="c.id" class="btn small" @click="addChar(c)">+ {{ c.name }}</button></div>
          </div>
          <div v-if="isGm" class="panel">
            <h3>Ameaças</h3>
            <p v-if="!allCreatures.length" class="small muted">Nenhuma no catálogo.</p>
            <input v-else v-model="creatureQ" placeholder="Buscar ameaça" aria-label="Buscar ameaça" style="margin-bottom:.4rem" />
            <div class="row" style="gap:.3rem"><button v-for="c in shownCreatures" :key="c.id" class="btn small" @click="addCreature(c)">+ {{ c.name }}</button></div>
          </div>
          <div class="panel stack">
            <h3 style="margin:0">Token livre</h3>
            <input v-model="custom.name" placeholder="Nome" aria-label="Nome do token" />
            <div class="row"><label class="btn small" style="color:var(--text)">Imagem<input type="file" accept="image/*" hidden @change="customImage" /></label>
              <span v-if="custom.imageUrl" class="small ok">imagem pronta</span>
              <button class="btn small primary" @click="addCustom">Adicionar</button></div>
          </div>
        </div>

        <div v-else-if="panel === 'cena' && scene" class="panel stack">
          <div><label>Nome</label><input :value="scene.name" @change="updScene({ name: $event.target.value })" /></div>
          <div class="row" style="flex-wrap:nowrap">
            <div><label>Colunas</label><input type="number" min="5" max="80" :value="cols" @change="updScene({ cols: Number($event.target.value) })" /></div>
            <div><label>Linhas</label><input type="number" min="5" max="80" :value="rows" @change="updScene({ rows: Number($event.target.value) })" /></div>
          </div>
          <label class="inline"><input type="checkbox" :checked="scene.grid !== false" @change="updScene({ grid: $event.target.checked })" /> Mostrar grade</label>
          <label class="btn small" style="color:var(--text);width:max-content">Imagem de fundo<input type="file" accept="image/*" hidden @change="setBackground" /></label>
          <button v-if="scene.backgroundUrl" class="btn small ghost" style="width:max-content" @click="updScene({ backgroundUrl: '' })">Tirar fundo</button>
          <p class="small muted">Cada quadrado = 1,5 m. Ajuste colunas e linhas para casar a grade com o mapa.</p>
          <button class="btn small danger" style="width:max-content" @click="deleteScene">Apagar cena</button>
        </div>

        <div v-else-if="panel === 'log'"><CampaignLog :campaign-id="id" height="calc(100vh - 200px)" /></div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.vtt { position: fixed; inset: 0; display: flex; flex-direction: column; }
.topbar { padding: .4rem .7rem; border-bottom: 1px solid var(--line); background: var(--bg2); }
.body { flex: 1; display: flex; min-height: 0; }
.viewport { flex: 1; position: relative; overflow: hidden; background: #08070b; cursor: grab; touch-action: none; }
.viewport.grabbing { cursor: grabbing; }
.empty { position: absolute; inset: 0; display: grid; place-items: center; }
.stage { position: absolute; left: 0; top: 0; transform-origin: 0 0; background: #15121c center/100% 100% no-repeat; box-shadow: 0 0 0 2px var(--line); }
.grid-overlay { position: absolute; inset: 0; pointer-events: none;
  background-image: linear-gradient(to right, #ffffff22 1px, transparent 1px), linear-gradient(to bottom, #ffffff22 1px, transparent 1px); }
.token { position: absolute; padding: 4px; user-select: none; touch-action: none; }
.token.movable { cursor: move; }
.token .img { width: 100%; height: 100%; border-radius: 50%; border: 3px solid var(--c); background: #222 center/cover no-repeat; display: grid; place-items: center; font-weight: 700; color: #fff; box-shadow: 0 2px 6px #000a; }
.token.sel .img { box-shadow: 0 0 0 3px #fff, 0 2px 8px #000; }
.token.hidden { opacity: .45; }
.token .label { position: absolute; left: 50%; bottom: -14px; transform: translateX(-50%); font-size: 11px; white-space: nowrap; background: #000b; padding: 0 4px; border-radius: 4px; pointer-events: none; }
.token .hp { position: absolute; left: 10%; right: 10%; top: -2px; height: 5px; background: #000a; border-radius: 3px; overflow: hidden; }
.token .hp div { height: 100%; background: var(--pv); }
.side { width: 320px; border-left: 1px solid var(--line); background: var(--bg); overflow-y: auto; padding: .6rem; }
@media (max-width: 800px) { .body { flex-direction: column; } .side { width: 100%; height: 40vh; border-left: 0; border-top: 1px solid var(--line); } }
</style>
