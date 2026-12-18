<script setup>
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'
import { useList } from '../composables/useLive.js'
import { backend, usingEmulators } from '../backend/index.js'
import { toastError } from '../composables/useToast.js'

const route = useRoute()
const router = useRouter()
const { user, ready, signIn } = useAuth()
const name = ref('')
const busy = ref(false)

watch(user, (u) => { if (u && route.query.next) router.replace(String(route.query.next)) }, { immediate: true })

async function login() {
  busy.value = true
  try { await signIn(backend.mode === 'local' || usingEmulators ? (name.value.trim() || 'Agente') : undefined) } catch (e) { toastError(e) } finally { busy.value = false }
}

const agents = useList(() => (user.value ? { col: 'characters', where: [['uid', '==', user.value.uid]] } : null))
const campaigns = useList(() => (user.value ? { col: 'campaigns', where: [['members', 'array-contains', user.value.uid]] } : null))
</script>

<template>
  <div v-if="!ready" class="muted">Carregando…</div>
  <section v-else-if="!user" class="hero">
    <h1>Mesa Paranormal</h1>
    <p class="muted">Fichas de agentes, campanhas, rolagens em tempo real, escudo do mestre, combates, mesa virtual e homebrew para o seu grupo jogar RPG de investigação paranormal.</p>
    <p class="small muted">Este é um conteúdo não oficial, publicado sob a Licença da Comunidade de Ordem Paranormal.</p>
    <div class="panel login">
      <template v-if="backend.mode === 'local' || usingEmulators">
        <label for="nm">Seu nome ({{ usingEmulators ? 'emulador' : 'modo demonstração' }})</label>
        <form class="row" style="flex-wrap:nowrap" @submit.prevent="login">
          <input id="nm" v-model="name" placeholder="Ex.: Arthur" autofocus />
          <button class="btn primary" :disabled="busy">Entrar</button>
        </form>
      </template>
      <button v-else class="btn primary" :disabled="busy" @click="login">Entrar com Google</button>
    </div>
  </section>
  <section v-else class="stack">
    <h1>Olá, {{ user.displayName }}</h1>
    <div class="grid cards">
      <router-link to="/agentes" class="card"><div class="body"><h3>Agentes</h3><p class="muted">{{ agents.data.value.length }} ficha(s)</p></div></router-link>
      <router-link to="/campanhas" class="card"><div class="body"><h3>Campanhas</h3><p class="muted">{{ campaigns.data.value.length }} campanha(s)</p></div></router-link>
      <router-link to="/ameacas" class="card"><div class="body"><h3>Ameaças</h3><p class="muted">Catálogo de criaturas do grupo</p></div></router-link>
      <router-link to="/homebrews" class="card"><div class="body"><h3>Homebrew</h3><p class="muted">Rituais, itens, habilidades e ameaças</p></div></router-link>
      <router-link to="/importar" class="card"><div class="body"><h3>Importar backup</h3><p class="muted">Traga suas fichas do site antigo</p></div></router-link>
    </div>
    <div v-if="campaigns.data.value.length" class="panel">
      <h2>Suas campanhas</h2>
      <div class="row">
        <router-link v-for="c in campaigns.data.value" :key="c.id" class="btn" :to="`/campanha/${c.id}`">{{ c.name }}</router-link>
      </div>
    </div>
  </section>
</template>

<style scoped>
.hero { max-width: 560px; margin: 8vh auto; text-align: center; }
.hero h1 { font-size: 2.4rem; }
.login { margin-top: 1.5rem; text-align: left; }
</style>
