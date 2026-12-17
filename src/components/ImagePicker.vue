<script setup>
import { ref } from 'vue'
import { uploadImage } from '../lib/image.js'
import { toastError } from '../composables/useToast.js'
const props = defineProps({ modelValue: String, label: { type: String, default: 'Imagem' }, maxSize: { type: Number, default: 512 } })
const emit = defineEmits(['update:modelValue'])
const busy = ref(false)
async function pick(e) {
  const f = e.target.files?.[0]
  if (!f) return
  busy.value = true
  try { emit('update:modelValue', await uploadImage(f, { maxSize: props.maxSize })) } catch (err) { toastError(err) } finally { busy.value = false; e.target.value = '' }
}
</script>

<template>
  <div class="picker">
    <label>{{ label }}</label>
    <div class="row">
      <div class="thumb" :style="modelValue ? { backgroundImage: `url(${$img(modelValue)})` } : {}">{{ modelValue ? '' : '?' }}</div>
      <div class="stack grow">
        <label class="btn small" style="display:inline-flex;width:max-content;color:var(--text)">
          {{ busy ? 'Enviando…' : 'Enviar imagem' }}
          <input type="file" accept="image/*" hidden :disabled="busy" @change="pick" />
        </label>
        <input :value="/^(data|img):/.test(modelValue || '') ? '' : modelValue" placeholder="…ou cole um link de imagem" @change="emit('update:modelValue', $event.target.value.trim())" />
        <button v-if="modelValue" type="button" class="btn small ghost" style="width:max-content" @click="emit('update:modelValue', '')">Remover imagem</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.thumb { width: 84px; height: 84px; border-radius: 10px; background: var(--bg2) center/cover no-repeat; border: 1px solid var(--line); display: grid; place-items: center; color: var(--muted); font-size: 1.6rem; flex-shrink: 0; }
</style>
