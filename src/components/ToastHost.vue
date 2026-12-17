<script setup>
import { toasts } from '../composables/useToast.js'
</script>

<template>
  <div class="toast-wrap" aria-live="polite">
    <div v-for="t in toasts" :key="t.id" class="toast" :class="t.type">
      <template v-if="t.roll">
        <div class="small muted">{{ t.roll.label || 'Rolagem' }} · {{ t.roll.formula }}</div>
        <div class="row">
          <span class="total" :class="{ ok: t.roll.crit, error: t.roll.fumble }">{{ t.roll.total }}</span>
          <span class="small muted">{{ t.roll.text }}</span>
        </div>
        <div v-if="t.roll.crit" class="small ok">Crítico!</div>
        <div v-else-if="t.roll.fumble" class="small error">Falha crítica (1 natural)</div>
      </template>
      <template v-else>{{ t.text }}</template>
    </div>
  </div>
</template>
