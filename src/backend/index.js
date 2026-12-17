import { createFirebaseBackend } from './firebase.js'
import { createLocalBackend } from './local.js'

const env = import.meta.env
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

// Com as variáveis do Firebase preenchidas usa o Firebase; senão, modo demonstração.
export const backend = config.apiKey && config.projectId
  ? createFirebaseBackend(config, { emulators: env.VITE_USE_EMULATORS === 'true' })
  : createLocalBackend()
export const usingEmulators = env.VITE_USE_EMULATORS === 'true'

// Converte Timestamp do Firestore, número ou texto ISO em milissegundos.
export function toMillis(v) {
  if (v == null) return Date.now()
  if (typeof v === 'number') return v
  if (typeof v === 'string') return Date.parse(v) || Date.now()
  if (typeof v.toMillis === 'function') return v.toMillis()
  if (typeof v.seconds === 'number') return v.seconds * 1000
  return Date.now()
}
