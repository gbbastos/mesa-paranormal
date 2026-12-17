<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'
import { backend } from '../backend/index.js'
import { toastError } from '../composables/useToast.js'

const route = useRoute()
const router = useRouter()
const { user } = useAuth()
const busy = ref(false)
const failed = ref(false)

async function join() {
  busy.value = true
  const { id, code } = route.params
  try {
    if (backend.mode === 'local') {
      // No modo demonstração não há servidor para conferir o código; confere aqui.
      const c = await backend.get(`campaigns/${id}`)
      if (!c || c.inviteCode !== code) throw new Error('Código inválido')
    }
    // O código vai junto; as regras do Firestore só deixam entrar se ele bater com o da campanha.
    await backend.update(`campaigns/${id}`, {
      members: backend.arrayUnion(user.value.uid),
      [`memberNames.${user.value.uid}`]: user.value.displayName,
      joinCode: `${code}:${user.value.uid}`,
    })
    router.replace(`/campanha/${id}`)
  } catch (e) {
    console.error(e); failed.value = true; busy.value = false
  }
}
</script>

<template>
  <div class="panel" style="max-width:480px;margin:8vh auto;text-align:center">
    <h1>Convite para campanha</h1>
    <p class="muted">Você foi convidado(a) para uma campanha. Depois de entrar, escolha qual agente vai jogar nela.</p>
    <p v-if="failed" class="error">Não deu para entrar: o link pode estar errado ou o mestre gerou um link novo.</p>
    <button class="btn primary" :disabled="busy" @click="join">Entrar na campanha</button>
  </div>
</template>
