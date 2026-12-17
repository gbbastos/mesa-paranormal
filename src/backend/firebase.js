// Backend real: Firebase (Auth com Google, Firestore e Storage).
import { initializeApp } from 'firebase/app'
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut as fbSignOut,
} from 'firebase/auth'
import {
  getFirestore, doc, collection, getDoc as fbGetDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc,
  onSnapshot, query, where, orderBy, limit as fbLimit, serverTimestamp, writeBatch, arrayUnion, arrayRemove, deleteField,
} from 'firebase/firestore'
import { getStorage, ref as sref, uploadBytes, getDownloadURL } from 'firebase/storage'

export function createFirebaseBackend(config) {
  const app = initializeApp(config)
  const auth = getAuth(app)
  const db = getFirestore(app)
  const storage = getStorage(app)

  const toObj = (snap) => (snap.exists() ? { id: snap.id, ...snap.data() } : null)

  function buildQuery(colPath, spec = {}) {
    const parts = []
    for (const [field, op, value] of spec.where || []) parts.push(where(field, op, value))
    if (spec.orderBy) parts.push(orderBy(spec.orderBy[0], spec.orderBy[1] || 'asc'))
    if (spec.limit) parts.push(fbLimit(spec.limit))
    return query(collection(db, colPath), ...parts)
  }

  // Firestore não aceita `undefined`; troca por null. Preserva os marcadores especiais
  // (arrayUnion, serverTimestamp...), que não são objetos simples.
  const clean = (v) => {
    if (v === undefined) return null
    if (Array.isArray(v)) return v.map(clean)
    if (v && typeof v === 'object') {
      if (Object.getPrototypeOf(v) !== Object.prototype) return v
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)]))
    }
    return v
  }

  return {
    mode: 'firebase',
    now: () => serverTimestamp(),
    arrayUnion: (...v) => arrayUnion(...v),
    arrayRemove: (...v) => arrayRemove(...v),
    deleteField: () => deleteField(),

    onUser(cb) {
      return onAuthStateChanged(auth, (u) =>
        cb(u ? { uid: u.uid, displayName: u.displayName || 'Agente', photoURL: u.photoURL || '', email: u.email || '' } : null))
    },
    async signIn() {
      await signInWithPopup(auth, new GoogleAuthProvider())
    },
    signOut: () => fbSignOut(auth),

    async get(path) {
      return toObj(await fbGetDoc(doc(db, path)))
    },
    async list(colPath, spec) {
      const snap = await getDocs(buildQuery(colPath, spec))
      return snap.docs.map(toObj)
    },
    watch(path, cb, onError) {
      return onSnapshot(doc(db, path), (s) => cb(toObj(s)), (e) => { console.error(path, e); onError?.(e); cb(null) })
    },
    watchList(colPath, spec, cb, onError) {
      return onSnapshot(buildQuery(colPath, spec), (s) => cb(s.docs.map(toObj)),
        (e) => { console.error(colPath, e); onError?.(e); cb([]) })
    },
    async create(colPath, data) {
      const r = await addDoc(collection(db, colPath), clean(data))
      return r.id
    },
    set: (path, data, merge = false) => setDoc(doc(db, path), clean(data), { merge }),
    // `patch` aceita caminhos com ponto: { 'stats.pv.current': 10 }
    update: (path, patch) => updateDoc(doc(db, path), clean(patch)),
    remove: (path) => deleteDoc(doc(db, path)),
    async removeMany(paths) {
      for (let i = 0; i < paths.length; i += 400) {
        const b = writeBatch(db)
        paths.slice(i, i + 400).forEach((p) => b.delete(doc(db, p)))
        await b.commit()
      }
    },
    async upload(blob, folder = 'images') {
      const uid = auth.currentUser?.uid || 'anon'
      const name = `${folder}/${uid}/${crypto.randomUUID()}.webp`
      const r = sref(storage, name)
      await uploadBytes(r, blob, { contentType: blob.type || 'image/webp' })
      return getDownloadURL(r)
    },
  }
}
