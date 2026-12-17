<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'
import { useDoc, useList } from '../composables/useLive.js'
import { backend, toMillis } from '../backend/index.js'
import { computeStats, normalizeSheet, CLASSES } from '../game/rules.js'
import { inviteLink, newInviteCode } from '../lib/campaign.js'
import { trimLog } from '../lib/log.js'
import CampaignLog from '../components/CampaignLog.vue'
import StatBar from '../components/StatBar.vue'
import { toast, toastError } from '../composables/useToast.js'

const route = useRoute()
const router = useRouter()
const { user } = useAuth()
const id = route.params.id
const { data: camp, loading } = useDoc(`campaigns/${id}`)
const isGm = computed(() => camp.value?.gmUid === user.value.uid)
const isMember = computed(() => camp.value?.members?.includes(user.value.uid))
const chars = useList(() => (isMember.value ? { col: 'characters', where: [['campaignId', '==', id]] } : null))
const mine = useList(() => ({ col: 'characters', where: [['uid', '==', user.value.uid]] }))
const combats = useList(() => (isMember.value ? { col: `campaigns/${id}/combats` } : null))
const available = computed(() => mine.data.value.filter((c) => c.campaignId !== id))
const pick = ref('')

const sheets = computed(() => chars.data.value.map((c) => ({ ...normalizeSheet(c), id: c.id })).map((c) => ({ ...c, calc: computeStats(c) })))
const sortedCombats = computed(() => [...combats.data.value].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)))

async function addAgent() {
  if (!pick.value) return
  try { await backend.update(`characters/${pick.value}`, { campaignId: id }); pick.value = ''; toast('Agente adicionado à campanha.') } catch (e) { toastError(e) }
}
async function removeAgent(c) {
  if (!confirm(`Tirar "${c.name}" da campanha? A ficha continua existindo.`)) return
  try { await backend.update(`characters/${c.id}`, { campaignId: null }) } catch (e) { toastError(e) }
}
async function removeMember(uid) {
  if (!confirm(`Remover ${camp.value.memberNames?.[uid] || 'este jogador'} da campanha?`)) return
  try {
    // Os agentes do jogador saem da campanha junto.
    for (const c of chars.data.value.filter((x) => x.uid === uid)) await backend.update(`characters/${c.id}`, { campaignId: null })
    await backend.update(`campaigns/${id}`, { members: backend.arrayRemove(uid), [`memberNames.${uid}`]: backend.deleteField() })
  } catch (e) { toastError(e) }
}
async function leave() {
  if (!confirm('Sair desta campanha? Seus agentes saem dela também.')) return
  try {
    for (const c of chars.data.value.filter((x) => x.uid === user.value.uid)) await backend.update(`characters/${c.id}`, { campaignId: null })
    await backend.update(`campaigns/${id}`, { members: backend.arrayRemove(user.value.uid), [`memberNames.${user.value.uid}`]: backend.deleteField() })
    router.push('/campanhas')
  } catch (e) { toastError(e) }
}
const copyInvite = () => navigator.clipboard.writeText(inviteLink(camp.value)).then(() => toast('Link de convite copiado.'))
async function regenInvite() {
  if (!confirm('Gerar um link novo? O link antigo para de funcionar.')) return
  await backend.update(`campaigns/${id}`, { inviteCode: newInviteCode() })
}
async function newCombat() {
  const name = prompt('Nome do combate', `Combate ${combats.data.value.length + 1}`)
  if (!name) return
  try {
    const cid = await backend.create(`campaigns/${id}/combats`, { name, combatants: [], round: 1, turn: 0, active: false, createdAt: backend.now() })
    router.push(`/campanha/${id}/combate/${cid}`)
  } catch (e) { toastError(e) }
}
async function cleanLog() {
  try { const n = await trimLog(id); toast(n ? `${n} mensagens antigas apagadas.` : 'O log já está dentro do limite.') } catch (e) { toastError(e) }
}
</script>

<template>
  <p v-if="loading" class="muted">Carregando…</p>
  <div v-else-if="!camp || !isMember" class="panel">
    <h2>Sem acesso</h2>
    <p class="muted">Você não participa desta campanha. Peça o link de convite ao mestre.</p>
  </div>
  <div v-else class="stack">
    <section class="panel hero" :style="camp.imageUrl ? { backgroundImage: `linear-gradient(90deg, var(--panel) 35%, #1d192588), url(${$img(camp.imageUrl)})` } : {}">
      <div class="row between">
        <div>
          <h1>{{ camp.name }}</h1>
          <p class="muted" style="white-space:pre-wrap">{{ camp.description }}</p>
          <p class="small">Mestre: <strong>{{ camp.memberNames?.[camp.gmUid] }}</strong></p>
        </div>
        <div class="row">
          <router-link v-if="isGm" class="btn primary" :to="`/campanha/${id}/mestre`">Escudo do mestre</router-link>
          <router-link class="btn" :to="`/campanha/${id}/mesa`">Mesa virtual</router-link>
          <router-link v-if="isGm" class="btn" :to="`/campanha/${id}/editar`">Editar</router-link>
          <button v-else class="btn ghost" @click="leave">Sair</button>
        </div>
      </div>
    </section>

    <div class="grid two">
      <div class="stack">
        <section class="panel">
          <h2>Agentes</h2>
          <p v-if="!sheets.length" class="muted small">Nenhum agente na campanha ainda.</p>
          <div class="agents">
            <div v-for="c in sheets" :key="c.id" class="agent">
              <router-link :to="`/agente/${c.id}`" class="pic" :style="c.imageUrl ? { backgroundImage: `url(${$img(c.imageUrl)})` } : {}"></router-link>
              <div class="grow stack" style="gap:.25rem">
                <div class="row between"><router-link :to="`/agente/${c.id}`"><strong>{{ c.name }}</strong></router-link>
                  <button v-if="isGm || c.uid === user.uid" class="btn small ghost" @click="removeAgent(c)">Tirar</button></div>
                <div class="small muted">{{ CLASSES[c.className]?.label }} · NEX {{ c.nex }}% · {{ camp.memberNames?.[c.uid] || c.player }}</div>
                <StatBar label="PV" :current="c.stats.pv.current" :max="c.calc.pv" color="var(--pv)" />
                <StatBar v-if="!c.useDetermination" label="SAN" :current="c.stats.san.current" :max="c.calc.san" color="var(--san)" />
              </div>
            </div>
          </div>
          <div class="row" style="margin-top:.8rem;flex-wrap:nowrap">
            <select v-model="pick" aria-label="Escolher agente"><option value="">Adicionar um agente seu…</option>
              <option v-for="c in available" :key="c.id" :value="c.id">{{ c.name }}{{ c.campaignId ? ' (está em outra campanha)' : '' }}</option></select>
            <button class="btn" :disabled="!pick" @click="addAgent">Adicionar</button>
          </div>
        </section>

        <section class="panel">
          <div class="row between"><h2 style="margin:0">Combates</h2><button v-if="isGm" class="btn small primary" @click="newCombat">+ Novo combate</button></div>
          <p v-if="!sortedCombats.length" class="muted small">Nenhum combate criado.</p>
          <div v-for="cb in sortedCombats" :key="cb.id" class="row between combat">
            <router-link :to="`/campanha/${id}/combate/${cb.id}`">{{ cb.name }}</router-link>
            <span class="small muted">{{ cb.active ? `Rodada ${cb.round}` : 'Não iniciado' }} · {{ cb.combatants?.length || 0 }} participantes</span>
          </div>
        </section>

        <section class="panel">
          <h2>Participantes</h2>
          <div v-for="uid in camp.members" :key="uid" class="row between combat">
            <router-link :to="`/perfil/${uid}`">{{ camp.memberNames?.[uid] || uid }}</router-link>
            <span class="row small">
              <span v-if="uid === camp.gmUid" class="tag accent">mestre</span>
              <button v-else-if="isGm" class="btn small ghost" @click="removeMember(uid)">Remover</button>
            </span>
          </div>
          <div v-if="isGm" class="stack" style="margin-top:.8rem">
            <label>Link de convite</label>
            <div class="row" style="flex-wrap:nowrap"><input readonly :value="inviteLink(camp)" aria-label="Link de convite" />
              <button class="btn small" @click="copyInvite">Copiar</button><button class="btn small" @click="regenInvite">Gerar novo</button></div>
          </div>
        </section>
      </div>

      <section class="panel">
        <div class="row between"><h2 style="margin:0">Log da campanha</h2>
          <button v-if="isGm" class="btn small ghost" title="Apaga mensagens além das 200 mais recentes" @click="cleanLog">Limpar antigas</button></div>
        <CampaignLog :campaign-id="id" height="560px" />
      </section>
    </div>
  </div>
</template>

<style scoped>
.hero { background-size: cover; background-position: center; min-height: 140px; }
.agents { display: flex; flex-direction: column; gap: .7rem; }
.agent { display: flex; gap: .7rem; }
.pic { width: 64px; height: 64px; border-radius: 10px; background: var(--bg2) center/cover no-repeat; border: 1px solid var(--line); flex-shrink: 0; }
.combat { padding: .35rem 0; border-bottom: 1px solid var(--line); }
</style>
