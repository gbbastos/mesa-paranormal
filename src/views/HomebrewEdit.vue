<script setup>
import { computed, reactive, ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'
import { backend } from '../backend/index.js'
import { ATTRIBUTES } from '../game/rules.js'
import { HB_TYPES, HB_FIELDS, blankData } from '../lib/homebrew.js'
import EntryList from '../components/EntryList.vue'
import ImagePicker from '../components/ImagePicker.vue'
import CreatureCard from '../components/CreatureCard.vue'
import { toast, toastError } from '../composables/useToast.js'

const route = useRoute()
const router = useRouter()
const { user } = useAuth()
const id = route.params.id
const hb = reactive({ type: route.params.type || 'ritual', name: '', public: false, data: blankData(route.params.type || 'ritual') })
const owner = ref(null)
const loaded = ref(!id)
const notFound = ref(false)
const busy = ref(false)

onMounted(async () => {
  if (!id) return
  const d = await backend.get(`homebrew/${id}`).catch(() => null)
  if (!d) { notFound.value = true; loaded.value = true; return }
  Object.assign(hb, { type: d.type, name: d.name, public: !!d.public, data: { ...blankData(d.type), ...d.data } })
  owner.value = { uid: d.uid, name: d.authorName }
  loaded.value = true
})
const canEdit = computed(() => !id || owner.value?.uid === user.value.uid)
const fields = computed(() => HB_FIELDS[hb.type])
const actionFields = [
  { key: 'name', label: 'Nome' }, { key: 'test', label: 'Teste (ex.: 3d20kh1+15)' },
  { key: 'damage', label: 'Dano (ex.: 4d8+10)' }, { key: 'description', label: 'Descrição', type: 'textarea' },
]

async function save() {
  if (!hb.name.trim()) return toast({ type: 'error', text: 'Dê um nome.' })
  busy.value = true
  try {
    const payload = { type: hb.type, name: hb.name.trim(), public: hb.public, data: JSON.parse(JSON.stringify(hb.data)) }
    if (id) await backend.update(`homebrew/${id}`, payload)
    else await backend.create('homebrew', { ...payload, uid: user.value.uid, authorName: user.value.displayName, createdAt: backend.now() })
    toast('Salvo.')
    router.push(hb.type === 'creature' ? '/ameacas' : '/homebrews')
  } catch (e) { toastError(e) } finally { busy.value = false }
}
async function copyToMe() {
  try {
    const nid = await backend.create('homebrew', { type: hb.type, name: hb.name, public: false, data: JSON.parse(JSON.stringify(hb.data)), uid: user.value.uid, authorName: user.value.displayName, copiedFrom: id, createdAt: backend.now() })
    router.push(`/homebrew/${nid}`)
    toast('Copiado. Agora você pode editar a sua cópia.')
  } catch (e) { toastError(e) }
}
</script>

<template>
  <p v-if="!loaded" class="muted">Carregando…</p>
  <p v-else-if="notFound" class="error">Homebrew não encontrado ou privado.</p>
  <div v-else class="stack">
    <div class="row between">
      <h1>{{ id ? (canEdit ? 'Editar' : '') : 'Novo' }} {{ HB_TYPES[hb.type].one.toLowerCase() }}</h1>
      <button v-if="!canEdit" class="btn primary" @click="copyToMe">Copiar para mim</button>
    </div>
    <p v-if="owner && !canEdit" class="muted">Criado por {{ owner.name }}.</p>

    <template v-if="!canEdit">
      <section class="panel">
        <h2>{{ hb.name }}</h2>
        <CreatureCard v-if="hb.type === 'creature'" :creature="{ name: hb.name, data: hb.data }" />
        <div v-else class="stack">
          <div v-for="f in fields" :key="f.key" v-show="hb.data[f.key] !== '' && hb.data[f.key] != null">
            <span class="small muted">{{ f.label }}:</span> <span style="white-space:pre-wrap">{{ hb.data[f.key] }}</span>
          </div>
        </div>
      </section>
    </template>

    <form v-else class="panel stack" @submit.prevent="save">
      <div class="grid form">
        <div><label>Tipo</label><select v-model="hb.type" :disabled="!!id" @change="hb.data = blankData(hb.type)">
          <option v-for="(t, k) in HB_TYPES" :key="k" :value="k">{{ t.one }}</option></select></div>
        <div style="grid-column: span 2"><label>Nome *</label><input v-model="hb.name" /></div>
        <div><label class="inline" style="margin-top:1.6rem"><input type="checkbox" v-model="hb.public" /> Público (o grupo vê e pode copiar)</label></div>
      </div>
      <ImagePicker v-if="hb.type === 'creature'" v-model="hb.data.imageUrl" label="Imagem" />
      <div v-if="hb.type === 'creature'">
        <label>Atributos</label>
        <div class="row">
          <label v-for="a in ATTRIBUTES" :key="a.key" class="inline">{{ a.short }} <input type="number" v-model.number="hb.data.attributes[a.key]" style="width:4rem" /></label>
        </div>
      </div>
      <div class="grid form">
        <div v-for="f in fields" :key="f.key" :style="f.wide || f.type === 'textarea' ? { gridColumn: '1 / -1' } : {}">
          <label>{{ f.label }}</label>
          <textarea v-if="f.type === 'textarea'" v-model="hb.data[f.key]" />
          <select v-else-if="f.type === 'select'" v-model="hb.data[f.key]"><option v-for="o in f.options" :key="o" :value="o">{{ o || '—' }}</option></select>
          <input v-else-if="f.type === 'number'" type="number" v-model.number="hb.data[f.key]" />
          <input v-else v-model="hb.data[f.key]" />
        </div>
      </div>
      <div v-if="hb.type === 'creature'">
        <h3>Ações e ataques</h3>
        <EntryList v-model="hb.data.actions" :fields="actionFields" add-label="+ Ação"
          :summary="(a) => [a.test, a.damage].filter(Boolean).join(' · ')" />
      </div>
      <div class="row end">
        <router-link class="btn" :to="hb.type === 'creature' ? '/ameacas' : '/homebrews'">Cancelar</router-link>
        <button class="btn primary" :disabled="busy">Salvar</button>
      </div>
    </form>
  </div>
</template>
