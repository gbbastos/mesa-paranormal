<script setup>
import { computed } from 'vue'
import { useAuth } from '../composables/useAuth.js'
import { ATTRIBUTES, ELEMENT_COLORS } from '../game/rules.js'
import { rollAndLog } from '../lib/log.js'
import { roll } from '../game/dice.js'
import { toast, toastError } from '../composables/useToast.js'

const props = defineProps({ creature: { type: Object, required: true }, campaignId: { type: String, default: null } })
const { user } = useAuth()
const d = computed(() => props.creature.data || {})

async function act(a) {
  try {
    const opts = { campaignId: props.campaignId, attrs: d.value.attributes, author: props.creature.name, uid: user.value.uid }
    if (a.test) toast({ roll: await rollAndLog({ ...opts, formula: a.test, label: a.name }), timeout: 7000 })
    if (a.damage) {
      const r = roll(a.damage, d.value.attributes)
      toast(`${a.name} — dano: ${r.total} (${r.text})`, { timeout: 7000 })
      if (props.campaignId) await rollAndLog({ ...opts, formula: a.damage, label: `${a.name} (dano)` })
    }
  } catch (e) { toastError(e) }
}
</script>

<template>
  <div class="cc stack">
    <div class="row" style="align-items:flex-start">
      <div v-if="d.imageUrl" class="pic" :style="{ backgroundImage: `url(${$img(d.imageUrl)})` }"></div>
      <div class="grow">
        <div class="row small" style="gap:.3rem">
          <span v-if="d.element" class="tag" :style="{ borderColor: ELEMENT_COLORS[d.element] }">{{ d.element }}</span>
          <span class="tag">VD {{ d.vd ?? '?' }}</span>
          <span v-if="d.kind" class="tag">{{ d.kind }}</span>
          <span v-if="d.size" class="tag">{{ d.size }}</span>
        </div>
        <div class="stats small">
          <span>PV <strong>{{ d.pv }}</strong></span><span>Defesa <strong>{{ d.defense }}</strong></span>
          <span>Iniciativa <strong>{{ d.initiative >= 0 ? '+' : '' }}{{ d.initiative }}</strong></span>
          <span v-if="d.perception != null">Percepção <strong>{{ d.perception }}</strong></span>
          <span v-if="d.movement">Deslocamento <strong>{{ d.movement }}</strong></span>
        </div>
        <div class="stats small">
          <span v-for="a in ATTRIBUTES" :key="a.key">{{ a.short }} <strong>{{ d.attributes?.[a.key] ?? 0 }}</strong></span>
        </div>
      </div>
    </div>
    <div v-if="d.presence" class="small"><strong>Presença perturbadora:</strong> {{ d.presence }}</div>
    <div v-if="d.resistances" class="small"><strong>Resistências:</strong> {{ d.resistances }}</div>
    <div v-if="d.vulnerabilities" class="small"><strong>Vulnerabilidades:</strong> {{ d.vulnerabilities }}</div>
    <div v-if="d.immunities" class="small"><strong>Imunidades:</strong> {{ d.immunities }}</div>
    <div v-if="d.skills" class="small"><strong>Perícias:</strong> {{ d.skills }}</div>
    <div v-if="d.abilities" class="small pre"><strong>Habilidades:</strong> {{ d.abilities }}</div>
    <div v-if="d.actions?.length">
      <strong class="small">Ações</strong>
      <div v-for="a in d.actions" :key="a.id || a.name" class="act">
        <div class="row between">
          <span><strong>{{ a.name }}</strong> <span class="small muted">{{ [a.test && `teste ${a.test}`, a.damage && `dano ${a.damage}`].filter(Boolean).join(' · ') }}</span></span>
          <button v-if="a.test || a.damage" class="btn small" @click="act(a)">Rolar</button>
        </div>
        <div v-if="a.description" class="small pre">{{ a.description }}</div>
      </div>
    </div>
    <div v-if="d.description" class="small pre muted">{{ d.description }}</div>
  </div>
</template>

<style scoped>
.pic { width: 110px; height: 110px; border-radius: 10px; background: var(--bg2) center/cover no-repeat; flex-shrink: 0; }
.stats { display: flex; gap: .8rem; flex-wrap: wrap; margin-top: .35rem; }
.act { background: var(--bg2); border: 1px solid var(--line); border-radius: 8px; padding: .35rem .5rem; margin-top: .35rem; }
.pre { white-space: pre-wrap; }
</style>
