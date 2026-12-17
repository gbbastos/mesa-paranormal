<script setup>
import { ref, computed } from 'vue'
import { useAuth } from '../composables/useAuth.js'
import { backend } from '../backend/index.js'
import { parseBackup, convertCharacter, convertHomebrew, stripHtml } from '../lib/importCris.js'
import { newInviteCode } from '../lib/campaign.js'
import { toast, toastError } from '../composables/useToast.js'

const { user } = useAuth()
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
  const result = { chars: 0, hb: 0, camps: 0, errors: [] }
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
    for (const c of camps.value.filter((x) => pickCamps.value.includes(x._id))) {
      try {
        const notes = c.anotations ? ['geral', 'previous', 'next'].map((k) => stripHtml(c.anotations[k])).filter(Boolean).join('\n\n') : ''
        const cid = await backend.create('campaigns', {
          name: c.name || 'Campanha', description: stripHtml(c.description), imageUrl: c.pictureURL || '',
          gmUid: user.value.uid, members: [user.value.uid], memberNames: { [user.value.uid]: user.value.displayName },
          inviteCode: newInviteCode(), createdAt: backend.now(),
        })
        if (notes) await backend.set(`campaigns/${cid}/private/gm`, { notes })
        for (const ch of c._characters || []) if (newCharId[ch._id]) await backend.update(`characters/${newCharId[ch._id]}`, { campaignId: cid })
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
        <p class="small muted">São recriadas com um link de convite novo. As anotações do mestre vão junto; o log antigo não.</p>
        <div class="row">
          <label v-for="c in camps" :key="c._id" class="inline"><input type="checkbox" :value="c._id" v-model="pickCamps" /> {{ c.name }}</label>
        </div>
      </template>
      <div class="row end"><button class="btn primary" :disabled="busy" @click="run">{{ busy ? 'Importando…' : 'Importar selecionados' }}</button></div>
    </template>
    <div v-if="done" class="panel">
      <p class="ok">Importados: {{ done.chars }} agente(s), {{ done.hb }} homebrew(s), {{ done.camps }} campanha(s).</p>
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
