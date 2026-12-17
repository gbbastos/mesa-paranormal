<script setup>
// Lista editável de entradas (habilidades, rituais, itens…).
// `fields`: [{ key, label, type: 'text'|'number'|'select'|'textarea'|'checkbox', options, wide }]
import { ref } from 'vue'
import { uid } from '../game/rules.js'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  fields: { type: Array, required: true },
  titleKey: { type: String, default: 'name' },
  summary: { type: Function, default: null },
  newItem: { type: Function, default: () => ({}) },
  editable: { type: Boolean, default: true },
  addLabel: { type: String, default: '+ Adicionar' },
  empty: { type: String, default: 'Nada aqui ainda.' },
})
const emit = defineEmits(['update:modelValue'])
const open = ref(new Set())

function toggle(id) {
  const s = new Set(open.value)
  s.has(id) ? s.delete(id) : s.add(id)
  open.value = s
}
function add() {
  const item = { id: uid(), [props.titleKey]: 'Novo', ...props.newItem() }
  emit('update:modelValue', [...props.modelValue, item])
  open.value = new Set([...open.value, item.id])
}
function patch(i, key, value) {
  const list = props.modelValue.map((x, j) => (j === i ? { ...x, [key]: value } : x))
  emit('update:modelValue', list)
}
function remove(i) {
  if (!confirm(`Remover "${props.modelValue[i][props.titleKey]}"?`)) return
  emit('update:modelValue', props.modelValue.filter((_, j) => j !== i))
}
function move(i, d) {
  const list = props.modelValue.slice()
  const j = i + d
  if (j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j], list[i]]
  emit('update:modelValue', list)
}
</script>

<template>
  <div class="entries">
    <p v-if="!modelValue.length" class="muted small">{{ empty }}</p>
    <div v-for="(item, i) in modelValue" :key="item.id || i" class="entry">
      <div class="head row between">
        <button type="button" class="title" @click="toggle(item.id)">
          <span class="caret">{{ open.has(item.id) ? '▾' : '▸' }}</span>
          <strong>{{ item[titleKey] || 'Sem nome' }}</strong>
          <span v-if="summary" class="small muted">{{ summary(item) }}</span>
        </button>
        <div class="row" style="gap:.25rem">
          <slot name="actions" :item="item" :index="i" />
          <template v-if="editable">
            <button type="button" class="btn small icon" title="Subir" @click="move(i, -1)">↑</button>
            <button type="button" class="btn small icon" title="Descer" @click="move(i, 1)">↓</button>
            <button type="button" class="btn small icon danger" title="Remover" @click="remove(i)">✕</button>
          </template>
        </div>
      </div>
      <div v-if="open.has(item.id)" class="grid form body">
        <div v-for="f in fields" :key="f.key" :style="f.wide || f.type === 'textarea' ? { gridColumn: '1 / -1' } : {}">
          <label v-if="f.type !== 'checkbox'">{{ f.label }}</label>
          <template v-if="!editable">
            <div v-if="f.type === 'textarea'" class="pre">{{ item[f.key] }}</div>
            <div v-else>{{ f.type === 'checkbox' ? (item[f.key] ? f.label : '') : item[f.key] }}</div>
          </template>
          <textarea v-else-if="f.type === 'textarea'" :value="item[f.key]" @change="patch(i, f.key, $event.target.value)" />
          <select v-else-if="f.type === 'select'" :value="item[f.key]" @change="patch(i, f.key, $event.target.value)">
            <option v-for="o in f.options" :key="o" :value="o">{{ o }}</option>
          </select>
          <label v-else-if="f.type === 'checkbox'" class="inline" style="margin-top:1.4rem"><input type="checkbox" :checked="item[f.key]" @change="patch(i, f.key, $event.target.checked)" /> {{ f.label }}</label>
          <input v-else :type="f.type || 'text'" :value="item[f.key]" @change="patch(i, f.key, f.type === 'number' ? Number($event.target.value) : $event.target.value)" />
        </div>
      </div>
    </div>
    <div v-if="editable" class="row" style="margin-top:.5rem">
      <button type="button" class="btn small" @click="add">{{ addLabel }}</button>
      <slot name="footer" />
    </div>
  </div>
</template>

<style scoped>
.entries { display: flex; flex-direction: column; gap: .4rem; }
.entry { background: var(--bg2); border: 1px solid var(--line); border-radius: 8px; }
.head { padding: .35rem .5rem; flex-wrap: nowrap; }
.title { background: none; border: 0; color: var(--text); cursor: pointer; display: flex; gap: .45rem; align-items: baseline; text-align: left; flex: 1; min-width: 0; flex-wrap: wrap; }
.caret { color: var(--muted); }
.body { padding: .2rem .6rem .7rem; }
.pre { white-space: pre-wrap; }
</style>
