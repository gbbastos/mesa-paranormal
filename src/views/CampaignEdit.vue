<script setup>
import { reactive, ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'
import { backend } from '../backend/index.js'
import { newInviteCode, deleteCampaign } from '../lib/campaign.js'
import ImagePicker from '../components/ImagePicker.vue'
import { toast, toastError } from '../composables/useToast.js'

const route = useRoute()
const router = useRouter()
const { user } = useAuth()
const id = route.params.id
const form = reactive({ name: '', description: '', imageUrl: '' })
const camp = ref(null)
const busy = ref(false)

onMounted(async () => {
  if (!id) return
  camp.value = await backend.get(`campaigns/${id}`)
  if (camp.value) Object.assign(form, { name: camp.value.name, description: camp.value.description || '', imageUrl: camp.value.imageUrl || '' })
})

async function save() {
  if (!form.name.trim()) return toast({ type: 'error', text: 'Dê um nome à campanha.' })
  busy.value = true
  try {
    if (id) {
      await backend.update(`campaigns/${id}`, { ...form })
      router.push(`/campanha/${id}`)
    } else {
      const newId = await backend.create('campaigns', {
        ...form, gmUid: user.value.uid, members: [user.value.uid],
        memberNames: { [user.value.uid]: user.value.displayName }, inviteCode: newInviteCode(), createdAt: backend.now(),
      })
      router.push(`/campanha/${newId}`)
    }
  } catch (e) { toastError(e) } finally { busy.value = false }
}
async function remove() {
  if (!confirm(`Apagar a campanha "${camp.value.name}", com log, combates e mesa? As fichas continuam existindo.`)) return
  busy.value = true
  try { await deleteCampaign(camp.value); toast('Campanha apagada.'); router.push('/campanhas') } catch (e) { toastError(e); busy.value = false }
}
</script>

<template>
  <h1>{{ id ? 'Editar campanha' : 'Nova campanha' }}</h1>
  <div v-if="id && camp && camp.gmUid !== user.uid" class="error">Só o mestre pode editar a campanha.</div>
  <form v-else class="panel stack" @submit.prevent="save">
    <div><label>Nome *</label><input v-model="form.name" /></div>
    <div><label>Descrição</label><textarea v-model="form.description" /></div>
    <ImagePicker v-model="form.imageUrl" label="Capa" />
    <div class="row between">
      <button v-if="id" type="button" class="btn danger" :disabled="busy" @click="remove">Apagar campanha</button><span v-else></span>
      <div class="row">
        <router-link class="btn" :to="id ? `/campanha/${id}` : '/campanhas'">Cancelar</router-link>
        <button class="btn primary" :disabled="busy">Salvar</button>
      </div>
    </div>
  </form>
</template>
