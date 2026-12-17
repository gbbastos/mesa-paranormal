<script setup>
defineProps({ title: String })
const emit = defineEmits(['close'])
</script>

<template>
  <div class="modal-back" @mousedown.self="emit('close')" @keydown.esc="emit('close')">
    <div class="modal" role="dialog" :aria-label="title">
      <div class="row between"><h2>{{ title }}</h2><button type="button" class="btn ghost icon" aria-label="Fechar" @click="emit('close')">✕</button></div>
      <slot />
    </div>
  </div>
</template>
