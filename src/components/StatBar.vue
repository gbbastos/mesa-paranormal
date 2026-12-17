<script setup>
import { computed } from 'vue'
const props = defineProps({
  label: String, current: { type: Number, default: 0 }, max: { type: Number, default: 0 },
  color: { type: String, default: 'var(--accent)' }, editable: Boolean,
})
const emit = defineEmits(['change'])
const pct = computed(() => (props.max > 0 ? Math.max(0, Math.min(100, (props.current / props.max) * 100)) : 0))
function set(v) {
  const n = Number(v)
  if (!Number.isNaN(n)) emit('change', n)
}
</script>

<template>
  <div class="statbar">
    <div class="row between small"><strong>{{ label }}</strong>
      <span v-if="editable" class="row" style="gap:.25rem">
        <button type="button" class="btn small icon" title="-5" @click="set(current - 5)">−5</button>
        <button type="button" class="btn small icon" title="-1" @click="set(current - 1)">−</button>
        <input class="cur" type="number" :value="current" @change="set($event.target.value)" :aria-label="label + ' atual'" />
        <span class="muted">/ {{ max }}</span>
        <button type="button" class="btn small icon" title="+1" @click="set(current + 1)">+</button>
        <button type="button" class="btn small icon" title="+5" @click="set(current + 5)">+5</button>
      </span>
      <span v-else>{{ current }} / {{ max }}</span>
    </div>
    <div class="bar"><div :style="{ width: pct + '%', background: color }"></div></div>
  </div>
</template>

<style scoped>
.statbar { display: flex; flex-direction: column; gap: .25rem; }
.cur { width: 4.2rem; padding: .1rem .3rem; text-align: center; }
</style>
