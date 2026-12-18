import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from './composables/useAuth.js'

const routes = [
  { path: '/', name: 'home', component: () => import('./views/Home.vue'), meta: { public: true } },
  { path: '/agentes', name: 'agents', component: () => import('./views/AgentList.vue') },
  { path: '/agentes/novo', name: 'agent-new', component: () => import('./views/AgentCreate.vue') },
  { path: '/agente/:id', name: 'agent', component: () => import('./views/AgentSheet.vue'), meta: { wide: true } },
  { path: '/agente/:id/live/:stat?', name: 'agent-live', component: () => import('./views/AgentStream.vue'), meta: { public: true, bare: true } },
  { path: '/campanhas', name: 'campaigns', component: () => import('./views/CampaignList.vue') },
  { path: '/campanhas/nova', name: 'campaign-new', component: () => import('./views/CampaignEdit.vue') },
  { path: '/campanha/:id', name: 'campaign', component: () => import('./views/CampaignPage.vue') },
  { path: '/campanha/:id/editar', name: 'campaign-edit', component: () => import('./views/CampaignEdit.vue') },
  { path: '/campanha/:id/mestre', name: 'gm-screen', component: () => import('./views/GmScreen.vue') },
  { path: '/campanha/:id/combate/:combatId', name: 'combat', component: () => import('./views/CombatPage.vue') },
  { path: '/campanha/:id/mesa', name: 'vtt', component: () => import('./views/VirtualTable.vue'), meta: { bare: true } },
  { path: '/convite/:id/:code', name: 'join', component: () => import('./views/JoinCampaign.vue') },
  { path: '/ameacas', name: 'threats', component: () => import('./views/ThreatList.vue') },
  { path: '/compendio', name: 'compendium', component: () => import('./views/CompendiumPage.vue') },
  { path: '/homebrews', name: 'homebrews', component: () => import('./views/HomebrewList.vue') },
  { path: '/homebrew/novo/:type', name: 'homebrew-new', component: () => import('./views/HomebrewEdit.vue') },
  { path: '/homebrew/:id', name: 'homebrew', component: () => import('./views/HomebrewEdit.vue') },
  { path: '/perfil/:uid', name: 'profile', component: () => import('./views/ProfilePage.vue') },
  { path: '/importar', name: 'import', component: () => import('./views/ImportPage.vue') },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('./views/NotFound.vue'), meta: { public: true } },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  if (to.meta.public) return true
  const { waitReady, user } = useAuth()
  await waitReady()
  if (!user.value) return { name: 'home', query: { next: to.fullPath } }
  return true
})

export default router
