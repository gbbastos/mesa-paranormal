<script setup>
import { ref, computed, nextTick, watch } from 'vue'
import { useList } from '../composables/useLive.js'
import { useAuth } from '../composables/useAuth.js'
import { toMillis } from '../backend/index.js'
import { rollAndLog, postMessage, LOG_LIMIT } from '../lib/log.js'
import { parse } from '../game/dice.js'
import { toast, toastError } from '../composables/useToast.js'

const props = defineProps({
  campaignId: { type: String, required: true },
  author: { type: String, default: '' },
  characterId: { type: String, default: null },
  attrs: { type: Object, default: () => ({}) },
  height: { type: String, default: '420px' },
})
const { user } = useAuth()
const { data } = useList(() => ({ col: `campaigns/${props.campaignId}/log`, orderBy: ['createdAt', 'desc'], limit: LOG_LIMIT }))
const items = computed(() => [...data.value].reverse())
const text = ref('')
const box = ref(null)

watch(() => items.value.length, async () => {
  await nextTick()
  if (box.value) box.value.scrollTop = box.value.scrollHeight
})

const isDice = (s) => { try { parse(s.replace(/^\/r(oll)?\s+/i, '')); return true } catch { return false } }

async function send() {
  const s = text.value.trim()
  if (!s) return
  const author = props.author || user.value?.displayName || 'Agente'
  try {
    if (/^\/r(oll)?\s+/i.test(s) || isDice(s)) {
      const r = await rollAndLog({ campaignId: props.campaignId, formula: s.replace(/^\/r(oll)?\s+/i, ''), attrs: props.attrs, author, uid: user.value.uid, characterId: props.characterId })
      toast({ roll: r })
    } else {
      await postMessage({ campaignId: props.campaignId, text: s, author, uid: user.value.uid, characterId: props.characterId })
    }
    text.value = ''
  } catch (e) { toastError(e) }
}
const time = (v) => {
  const d = new Date(toMillis(v))
  const hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  // Mensagens de outro dia (como as trazidas do site antigo) mostram a data também.
  return d.toDateString() === new Date().toDateString() ? hm : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })} ${hm}`
}
</script>

<template>
  <div class="log">
    <div ref="box" class="entries" :style="{ height }">
      <p v-if="!items.length" class="muted small center">Nada por aqui ainda. Role um dado ou mande uma mensagem.</p>
      <div v-for="m in items" :key="m.id" class="entry" :class="m.kind">
        <div class="meta"><strong>{{ m.author }}</strong> <span class="muted">{{ time(m.createdAt) }}</span></div>
        <template v-if="m.kind === 'text'"><div class="msg">{{ m.text }}</div></template>
        <template v-else>
          <div class="small muted">{{ [m.label, m.formula].filter(Boolean).join(' · ') }}</div>
          <div class="row" style="gap:.5rem">
            <span class="total" :class="{ ok: m.crit, error: m.fumble }">{{ m.total }}</span>
            <span class="small muted">{{ m.text }}</span>
            <span v-if="m.crit" class="tag accent">crítico</span>
            <span v-if="m.fumble" class="tag">1 natural</span>
          </div>
          <div v-if="m.damage" class="small">Dano: <strong>{{ m.damage.total }}</strong> <span v-if="m.damage.formula || m.damage.text" class="muted">({{ [m.damage.formula, m.damage.text].filter(Boolean).join(': ') }})</span></div>
        </template>
      </div>
    </div>
    <form class="row" style="margin-top:.5rem;flex-wrap:nowrap" @submit.prevent="send">
      <input v-model="text" placeholder="Mensagem ou dado (ex.: 2d20kh1+5)" aria-label="Mensagem ou rolagem" />
      <button class="btn primary">Enviar</button>
    </form>
  </div>
</template>

<style scoped>
.entries { overflow-y: auto; display: flex; flex-direction: column; gap: .45rem; padding-right: .3rem; }
.entry { background: var(--bg2); border: 1px solid var(--line); border-radius: 8px; padding: .4rem .6rem; }
.entry.roll { border-left: 3px solid var(--accent2); }
.meta { font-size: .8rem; }
.total { font-size: 1.35rem; font-weight: 700; }
.msg { white-space: pre-wrap; word-break: break-word; }
</style>
