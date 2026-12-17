<script setup>
import { useAuth } from '../composables/useAuth.js'
import { useList } from '../composables/useLive.js'
const { user } = useAuth()
const { data, loading } = useList(() => ({ col: 'campaigns', where: [['members', 'array-contains', user.value.uid]] }))
</script>

<template>
  <div class="row between">
    <h1>Campanhas</h1>
    <router-link to="/campanhas/nova" class="btn primary">+ Nova campanha</router-link>
  </div>
  <p v-if="loading" class="muted">Carregando…</p>
  <p v-else-if="!data.length" class="muted">Você ainda não está em nenhuma campanha. Crie uma ou peça o link de convite ao mestre.</p>
  <div class="grid cards">
    <router-link v-for="c in data" :key="c.id" :to="`/campanha/${c.id}`" class="card">
      <div class="cover" :style="c.imageUrl ? { backgroundImage: `url(${$img(c.imageUrl)})` } : {}">{{ c.imageUrl ? '' : '◈' }}</div>
      <div class="body">
        <h3>{{ c.name }}</h3>
        <div class="small muted">{{ c.gmUid === user.uid ? 'Você é o mestre' : `Mestre: ${c.memberNames?.[c.gmUid] || '—'}` }} · {{ c.members?.length || 0 }} participante(s)</div>
      </div>
    </router-link>
  </div>
</template>
