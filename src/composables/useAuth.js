import { ref, readonly } from 'vue'
import { backend } from '../backend/index.js'

const user = ref(null)
const profile = ref(null)
const ready = ref(false)
let readyResolve
const readyPromise = new Promise((r) => (readyResolve = r))
let stopProfile = null

backend.onUser(async (u) => {
  stopProfile?.(); stopProfile = null
  user.value = u
  profile.value = null
  if (u) {
    // Garante o documento do usuário (perfil) na primeira entrada.
    const existing = await backend.get(`users/${u.uid}`)
    if (!existing) {
      await backend.set(`users/${u.uid}`, {
        displayName: u.displayName, photoURL: u.photoURL || '', bio: '', createdAt: backend.now(),
      })
    }
    stopProfile = backend.watch(`users/${u.uid}`, (p) => {
      profile.value = p
      // Nome e foto do perfil (editáveis) têm prioridade sobre os da conta Google.
      if (p && user.value?.uid === u.uid) user.value = { ...u, displayName: p.displayName || u.displayName, photoURL: p.photoURL || u.photoURL }
    })
  }
  ready.value = true
  readyResolve()
})

export function useAuth() {
  return {
    user: readonly(user),
    profile: readonly(profile),
    ready: readonly(ready),
    waitReady: () => readyPromise,
    signIn: (name) => backend.signIn(name),
    signOut: () => backend.signOut(),
  }
}
export const currentUid = () => user.value?.uid || null
