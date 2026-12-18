<script setup>
import { ref, computed } from 'vue'
import { useAuth } from '../composables/useAuth.js'
import { backend } from '../backend/index.js'
import { parseBackup, convertCharacter, convertHomebrew, convertCreature, convertLog, convertScenes, convertCombats, investigationNotes, stripHtml, absUrl } from '../lib/importCris.js'
import { useCompendium } from '../composables/useCompendium.js'
import { uid as newId } from '../game/rules.js'
import { newInviteCode } from '../lib/campaign.js'
import { toast, toastError } from '../composables/useToast.js'

const { user } = useAuth()
const compendium = useCompendium()
const backup = ref(null)
const fileName = ref('')
const pickChars = ref([])
const pickHb = ref([])
const pickCamps = ref([])
const busy = ref(false)
const done = ref(null)

async function onFile(e) {
  const f = e.target.files?.[0]
  if (!f) return
  try {
    const b = parseBackup(await f.text())
    backup.value = b
    fileName.value = f.name
    pickChars.value = b.characters.map((c) => c._id)
    pickHb.value = b.homebrew.map((_, i) => i)
    pickCamps.value = gmCampaigns(b).map((c) => c._id)
    done.value = null
  } catch (err) { toastError(err) }
}
const gmCampaigns = (b) => b.campaigns.filter((c) => c.uid === b.uid)
const camps = computed(() => (backup.value ? gmCampaigns(backup.value) : []))
const hbLabel = { homebrewRituals: 'Ritual', homebrewItems: 'Item', homebrewPowers: 'Poder', homebrewCreatures: 'Ameaça' }

async function run() {
  busy.value = true
  const result = { chars: 0, hb: 0, camps: 0, log: 0, scenes: 0, combats: 0, errors: [] }
  const newCharId = {}
  try {
    for (const c of backup.value.characters.filter((x) => pickChars.value.includes(x._id))) {
      try {
        const id = await backend.create('characters', { ...convertCharacter(c, user.value.uid), createdAt: backend.now(), updatedAt: backend.now() })
        newCharId[c._id] = id; result.chars++
      } catch (e) { result.errors.push(`${c.name}: ${e.message}`) }
    }
    for (const i of pickHb.value) {
      const { kind, raw } = backup.value.homebrew[i]
      try {
        const h = convertHomebrew(kind, raw)
        await backend.create('homebrew', { ...h, uid: user.value.uid, authorName: user.value.displayName, public: true, createdAt: backend.now() })
        result.hb++
      } catch (e) { result.errors.push(`${raw.name}: ${e.message}`) }
    }
    if (camps.value.some((c) => pickCamps.value.includes(c._id) && c.combats?.length)) await compendium.ready()
    const fold = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
    const createdCreatures = {}
    async function creatureRef(raw) {
      const cp = compendium.byType('creature').find((x) => fold(x.name) === fold(raw.name))
      if (cp) return cp
      const key = fold(raw.name)
      if (!createdCreatures[key]) {
        const conv = convertCreature(raw)
        const hid = await backend.create('homebrew', { uid: user.value.uid, authorName: user.value.displayName, type: 'creature', name: conv.name, data: conv.data, public: false, createdAt: backend.now() })
        createdCreatures[key] = { id: hid, ...conv }
      }
      return createdCreatures[key]
    }
    for (const c of camps.value.filter((x) => pickCamps.value.includes(x._id))) {
      try {
        const notes = [
          c.anotations ? ['geral', 'previous', 'next'].map((k) => stripHtml(c.anotations[k])).filter(Boolean).join('\n\n') : '',
          investigationNotes(c),
        ].filter(Boolean).join('\n\n')
        const cid = await backend.create('campaigns', {
          name: c.name || 'Campanha', description: stripHtml(c.description), imageUrl: absUrl(c.pictureURL),
          gmUid: user.value.uid, members: [user.value.uid], memberNames: { [user.value.uid]: user.value.displayName },
          inviteCode: newInviteCode(), createdAt: backend.now(),
        })
        if (notes) await backend.set(`campaigns/${cid}/private/gm`, { notes })
        for (const ch of c._characters || []) if (newCharId[ch._id]) await backend.update(`characters/${newCharId[ch._id]}`, { campaignId: cid })

        // Log antigo (as últimas 200 mensagens, com a data original).
        for (const m of convertLog(c._log)) {
          try {
            await backend.create(`campaigns/${cid}/log`, { ...m, uid: user.value.uid, createdAt: m.createdAt || backend.now() })
            result.log++
          } catch (e) { result.errors.push(`Log de ${c.name}: ${e.message}`); break }
        }

        // Cenas e tokens da mesa virtual.
        const { scenes, activeKey } = convertScenes(c._vtt)
        let active = null
        for (const sc of scenes) {
          const sid = await backend.create(`campaigns/${cid}/board`, {
            name: sc.name, backgroundUrl: sc.backgroundUrl, cols: sc.cols, rows: sc.rows, grid: true, order: sc.order, createdAt: backend.now(),
          })
          if (sc.key === activeKey || !active) active = sid
          for (const t of sc.tokens) {
            await backend.create(`campaigns/${cid}/tokens`, {
              sceneId: sid, name: t.name, imageUrl: t.imageUrl, x: t.x, y: t.y, size: t.size, color: '#b98cff',
              hidden: false, ownerUid: user.value.uid, createdAt: backend.now(),
            })
          }
          result.scenes++
        }
        if (active) await backend.update(`campaigns/${cid}`, { activeScene: active })

        // Combates salvos, com as ameaças (do Compêndio quando o nome bate; senão viram homebrew seu).
        for (const cb of convertCombats(c.combats)) {
          const combatants = []
          for (const { raw, initiative } of cb.creatures) {
            const cr = await creatureRef(raw)
            const d = cr.data || {}
            combatants.push({
              id: newId(), kind: 'threat', refId: cr.id, name: raw.name || cr.name, imageUrl: d.imageUrl || '',
              pv: Number(raw.pvCurrent ?? d.pv) || 0, pvMax: Number(raw.pvMax ?? d.pv) || 0, defense: Number(raw.defense ?? d.defense) || 10,
              initBonus: Number(d.initiative) || 0, initAttr: Number(d.attributes?.agi) || 1, initiative, conditions: [], hidden: true,
            })
          }
          await backend.create(`campaigns/${cid}/combats`, { name: cb.name, combatants, round: 1, turn: 0, active: false, createdAt: backend.now() })
          result.combats++
        }
        result.camps++
      } catch (e) { result.errors.push(`${c.name}: ${e.message}`) }
    }
    done.value = result
    toast('Importação concluída.')
  } finally { busy.value = false }
}
</script>

<template>
  <h1>Importar do site antigo</h1>
  <section class="panel stack">
    <h2>1. Gere o backup (enquanto o site antigo estiver no ar)</h2>
    <ol class="small">
      <li>Abra o site antigo no computador e entre com a sua conta Google.</li>
      <li>Aperte <kbd>F12</kbd> e abra a aba <strong>Console</strong> (se pedir, digite <code>allow pasting</code>).</li>
      <li>Cole todo o conteúdo do arquivo <a href="/exportar-dados-cris.js" target="_blank">exportar-dados-cris.js</a> e aperte Enter.</li>
      <li>Um arquivo <code>cris-backup-AAAA-MM-DD.json</code> é baixado. Cada pessoa do grupo faz isso na própria conta.</li>
    </ol>
  </section>

  <section class="panel stack">
    <h2>2. Envie o arquivo</h2>
    <input type="file" accept="application/json,.json" @change="onFile" aria-label="Arquivo de backup" />
    <template v-if="backup">
      <p class="small muted">{{ fileName }}</p>
      <h3>Agentes ({{ backup.characters.length }})</h3>
      <div class="row">
        <label v-for="c in backup.characters" :key="c._id" class="inline"><input type="checkbox" :value="c._id" v-model="pickChars" /> {{ c.name }} <span class="small muted">({{ c.className }} {{ c.nex }})</span></label>
      </div>
      <p v-if="backup.otherCharacters.length" class="small muted">O backup também tem {{ backup.otherCharacters.length }} ficha(s) de outros jogadores das suas campanhas. Cada jogador importa as próprias fichas pelo backup dele.</p>
      <h3>Homebrews ({{ backup.homebrew.length }})</h3>
      <p class="small muted">Entram como públicos, para o grupo poder usar. Dá para mudar depois.</p>
      <div class="row">
        <label v-for="(h, i) in backup.homebrew" :key="i" class="inline"><input type="checkbox" :value="i" v-model="pickHb" /> {{ h.raw.name }} <span class="small muted">({{ hbLabel[h.kind] }})</span></label>
      </div>
      <template v-if="camps.length">
        <h3>Campanhas em que você era mestre ({{ camps.length }})</h3>
        <p class="small muted">São recriadas com um link de convite novo. Vêm junto: as anotações e fichas de investigação (nas anotações do mestre), as últimas 200 mensagens do log (sem as rolagens secretas), as cenas da mesa virtual com os tokens e os combates salvos. Os jogadores entram de novo pelo convite.</p>
        <div class="row">
          <label v-for="c in camps" :key="c._id" class="inline"><input type="checkbox" :value="c._id" v-model="pickCamps" /> {{ c.name }}</label>
        </div>
      </template>
      <div class="row end"><button class="btn primary" :disabled="busy" @click="run">{{ busy ? 'Importando…' : 'Importar selecionados' }}</button></div>
    </template>
    <div v-if="done" class="panel">
      <p class="ok">Importados: {{ done.chars }} agente(s), {{ done.hb }} homebrew(s), {{ done.camps }} campanha(s){{ done.camps ? ` com ${done.log} mensagem(ns) de log, ${done.scenes} cena(s) e ${done.combats} combate(s)` : '' }}.</p>
      <p v-if="done.camps || done.chars" class="small muted">As imagens ainda apontam para o site antigo. Para guardar uma cópia delas no seu banco antes que ele saia do ar, quem cuida do site roda no Cloud Shell: <code>bash scripts/copiar-imagens-cris.sh</code></p>
      <p v-for="e in done.errors" :key="e" class="error small">{{ e }}</p>
      <div class="row"><router-link class="btn" to="/agentes">Ver agentes</router-link><router-link class="btn" to="/campanhas">Ver campanhas</router-link></div>
    </div>
  </section>

  <section class="panel">
    <h2>Importar uma ficha deste app</h2>
    <p class="small muted">Para fichas exportadas aqui mesmo, com o botão "Exportar" da ficha.</p>
    <label class="btn" style="display:inline-flex;color:var(--text);width:max-content">Escolher arquivo .json
      <input type="file" accept=".json" hidden @change="async (e) => { try { const d = JSON.parse(await e.target.files[0].text()); const { id, ...rest } = d; const nid = await backend.create('characters', { ...rest, uid: user.uid, campaignId: null, createdAt: backend.now(), updatedAt: backend.now() }); toast('Ficha importada.'); $router.push(`/agente/${nid}`) } catch (err) { toastError(err) } }" />
    </label>
  </section>
</template>
