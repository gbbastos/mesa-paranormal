<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'
import { useDoc, useList } from '../composables/useLive.js'
import { backend } from '../backend/index.js'
import { HB_TYPES } from '../lib/homebrew.js'
import ImagePicker from '../components/ImagePicker.vue'
import { toast, toastError } from '../composables/useToast.js'

const route = useRoute()
const { user } = useAuth()
const uid = route.params.uid
const { data: profile, loading } = useDoc(`users/${uid}`)
const isMe = computed(() => uid === user.value.uid)
const hbs = useList(() => ({ col: 'homebrew', where: [['uid', '==', uid], ['public', '==', true]] }))
const agents = useList(() => (isMe.value ? { col: 'characters', where: [['uid', '==', uid]] } : null))
const campaigns = useList(() => (isMe.value ? { col: 'campaigns', where: [['members', 'array-contains', uid]] } : null))
const form = ref({ displayName: '', bio: '', photoURL: '' })
watch(profile, (p) => { if (p) form.value = { displayName: p.displayName || '', bio: p.bio || '', photoURL: p.photoURL || '' } }, { immediate: true })

async function save() {
  try {
    await backend.update(`users/${uid}`, { ...form.value })
    // Atualiza o nome mostrado nas campanhas.
    for (const c of campaigns.data.value) await backend.update(`campaigns/${c.id}`, { [`memberNames.${uid}`]: form.value.displayName }).catch(() => {})
    toast('Perfil salvo.')
  } catch (e) { toastError(e) }
}
</script>

<template>
  <p v-if="loading" class="muted">Carregando…</p>
  <p v-else-if="!profile" class="error">Perfil não encontrado.</p>
  <div v-else class="grid two">
    <section class="panel stack">
      <div class="row">
        <div class="avatar" :style="profile.photoURL ? { backgroundImage: `url(${$img(profile.photoURL)})` } : {}"></div>
        <div><h1>{{ profile.displayName }}</h1><p class="muted" style="white-space:pre-wrap">{{ profile.bio }}</p></div>
      </div>
      <template v-if="isMe">
        <hr />
        <div><label>Nome</label><input v-model="form.displayName" /></div>
        <div><label>Sobre você</label><textarea v-model="form.bio" /></div>
        <ImagePicker v-model="form.photoURL" label="Foto" :max-size="256" />
        <div class="row end"><button class="btn primary" @click="save">Salvar perfil</button></div>
        <p class="small muted">{{ agents.data.value.length }} agente(s) · {{ campaigns.data.value.length }} campanha(s)</p>
      </template>
    </section>
    <section class="panel">
      <h2>Homebrews públicos</h2>
      <p v-if="!hbs.data.value.length" class="muted small">Nenhum.</p>
      <div v-for="h in hbs.data.value" :key="h.id" class="row between" style="padding:.3rem 0;border-bottom:1px solid var(--line)">
        <router-link :to="`/homebrew/${h.id}`">{{ h.name }}</router-link><span class="small muted">{{ HB_TYPES[h.type]?.one }}</span>
      </div>
    </section>
  </div>
</template>

<style scoped>
.avatar { width: 84px; height: 84px; border-radius: 50%; background: var(--bg2) center/cover no-repeat; border: 1px solid var(--line); flex-shrink: 0; }
</style>
