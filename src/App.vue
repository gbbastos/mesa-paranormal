<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from './composables/useAuth.js'
import { backend } from './backend/index.js'
import ToastHost from './components/ToastHost.vue'

const route = useRoute()
const router = useRouter()
const { user, signOut } = useAuth()
const bare = computed(() => route.meta.bare)
async function logout() {
  await signOut()
  router.push('/')
}
</script>

<template>
  <div v-if="!bare && backend.mode === 'local'" class="demo-banner">
    Modo demonstração: os dados ficam só neste navegador. Configure o Firebase para jogar com o grupo (veja o README).
  </div>
  <header v-if="!bare" class="top">
    <div class="container row between" style="padding-top:.6rem;padding-bottom:.6rem">
      <router-link to="/" class="brand">◈ Mesa Paranormal</router-link>
      <nav v-if="user" class="row nav">
        <router-link to="/agentes">Agentes</router-link>
        <router-link to="/campanhas">Campanhas</router-link>
        <router-link to="/ameacas">Ameaças</router-link>
        <router-link to="/compendio">Compêndio</router-link>
        <router-link to="/homebrews">Homebrew</router-link>
        <router-link to="/importar">Importar</router-link>
      </nav>
      <div v-if="user" class="row">
        <router-link :to="`/perfil/${user.uid}`" class="row user">
          <img v-if="user.photoURL" :src="$img(user.photoURL)" alt="" referrerpolicy="no-referrer" />
          <span>{{ user.displayName }}</span>
        </router-link>
        <button class="btn small ghost" @click="logout">Sair</button>
      </div>
    </div>
  </header>
  <main :class="{ container: !bare, wide: route.meta.wide }">
    <router-view :key="route.path" />
  </main>
  <footer v-if="!bare" class="foot container small muted">
    Este é um conteúdo não oficial, publicado sob a Licença da Comunidade de Ordem Paranormal.
    Contém material gerado por inteligência artificial.
  </footer>
  <ToastHost />
</template>

<style scoped>
.top { border-bottom: 1px solid var(--line); background: #0f0d13cc; backdrop-filter: blur(6px); position: sticky; top: 0; z-index: 20; }
.brand { font-weight: 700; font-size: 1.1rem; color: var(--text); letter-spacing: .02em; }
.nav a { color: var(--muted); padding: .2rem .1rem; }
.nav a.router-link-active { color: var(--text); border-bottom: 2px solid var(--accent); }
.user { color: var(--text); gap: .4rem; }
.user img { width: 28px; height: 28px; border-radius: 50%; }
.foot { border-top: 1px solid var(--line); margin-top: 3rem; padding-top: 1rem; padding-bottom: 1.5rem; }
@media (max-width: 760px) { .nav { order: 3; width: 100%; justify-content: space-between; } }
</style>
