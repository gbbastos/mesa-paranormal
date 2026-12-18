// Testes das regras do Firestore. Rodam no emulador: npm run test:rules
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, getDocs, arrayUnion, arrayRemove } from 'firebase/firestore'

let env
const db = (uid) => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore())

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'mesa-paranormal-test',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  })
})
afterAll(() => env?.cleanup())

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore()
    await setDoc(doc(d, 'campaigns/c1'), { name: 'C', gmUid: 'gm', members: ['gm', 'ana'], memberNames: { gm: 'GM', ana: 'Ana' }, inviteCode: 'SEGREDO' })
    await setDoc(doc(d, 'characters/ana1'), { uid: 'ana', name: 'Ana', campaignId: 'c1', shareStream: false, gmCanEdit: true })
    await setDoc(doc(d, 'characters/ana2'), { uid: 'ana', name: 'Ana 2', campaignId: null, shareStream: true })
    await setDoc(doc(d, 'characters/bob1'), { uid: 'bob', name: 'Bob', campaignId: null, shareStream: false })
    await setDoc(doc(d, 'homebrew/h1'), { uid: 'ana', type: 'ritual', name: 'R', public: false })
    await setDoc(doc(d, 'homebrew/h2'), { uid: 'ana', type: 'ritual', name: 'R2', public: true })
  })
})

describe('fichas', () => {
  it('dono lê e edita; estranho não', async () => {
    await assertSucceeds(getDoc(doc(db('bob'), 'characters/bob1')))
    await assertFails(getDoc(doc(db('ana'), 'characters/bob1')))
    await assertSucceeds(updateDoc(doc(db('bob'), 'characters/bob1'), { name: 'B' }))
    await assertFails(updateDoc(doc(db('ana'), 'characters/bob1'), { name: 'X' }))
  })
  it('overlay: documento avulso com shareStream é público, mas não dá para listar', async () => {
    await assertSucceeds(getDoc(doc(db(null), 'characters/ana2')))
    await assertFails(getDocs(query(collection(db('bob'), 'characters'), where('shareStream', '==', true))))
  })
  it('membros listam as fichas da campanha; quem não é membro não', async () => {
    await assertSucceeds(getDocs(query(collection(db('gm'), 'characters'), where('campaignId', '==', 'c1'))))
    await assertFails(getDocs(query(collection(db('bob'), 'characters'), where('campaignId', '==', 'c1'))))
    await assertSucceeds(getDocs(query(collection(db('ana'), 'characters'), where('uid', '==', 'ana'))))
  })
  it('mestre edita se permitido e sempre pode tirar da campanha', async () => {
    await assertSucceeds(updateDoc(doc(db('gm'), 'characters/ana1'), { 'stats.pv.current': 3 }))
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'characters/ana1'), { gmCanEdit: false }))
    await assertFails(updateDoc(doc(db('gm'), 'characters/ana1'), { name: 'mudei' }))
    await assertSucceeds(updateDoc(doc(db('gm'), 'characters/ana1'), { campaignId: null }))
  })
  it('não dá para pôr ficha em campanha alheia nem criar ficha de outro', async () => {
    await assertFails(updateDoc(doc(db('bob'), 'characters/bob1'), { campaignId: 'c1' }))
    await assertFails(addDoc(collection(db('bob'), 'characters'), { uid: 'ana', name: 'x', campaignId: null }))
    await assertSucceeds(addDoc(collection(db('bob'), 'characters'), { uid: 'bob', name: 'x', campaignId: null }))
  })
})

describe('campanhas', () => {
  it('só membros leem', async () => {
    await assertSucceeds(getDoc(doc(db('ana'), 'campaigns/c1')))
    await assertFails(getDoc(doc(db('bob'), 'campaigns/c1')))
    await assertSucceeds(getDocs(query(collection(db('ana'), 'campaigns'), where('members', 'array-contains', 'ana'))))
  })
  it('entrar exige o código certo, amarrado ao próprio uid', async () => {
    const ref = doc(db('bob'), 'campaigns/c1')
    await assertFails(updateDoc(ref, { members: arrayUnion('bob'), 'memberNames.bob': 'Bob', joinCode: 'ERRADO:bob' }))
    await assertFails(updateDoc(ref, { members: arrayUnion('bob'), 'memberNames.bob': 'Bob', joinCode: 'SEGREDO:ana' }))
    await assertSucceeds(updateDoc(ref, { members: arrayUnion('bob'), 'memberNames.bob': 'Bob', joinCode: 'SEGREDO:bob' }))
    // Depois disso, outra pessoa sem o código não aproveita o joinCode já gravado.
    await assertFails(updateDoc(doc(db('eve'), 'campaigns/c1'), { members: arrayUnion('eve'), 'memberNames.eve': 'Eve' }))
  })
  it('ao entrar não dá para tirar ninguém nem virar mestre', async () => {
    await assertFails(updateDoc(doc(db('bob'), 'campaigns/c1'), { members: ['bob'], 'memberNames.bob': 'Bob', joinCode: 'SEGREDO:bob' }))
    await assertFails(updateDoc(doc(db('bob'), 'campaigns/c1'), { gmUid: 'bob', members: arrayUnion('bob'), joinCode: 'SEGREDO:bob' }))
  })
  it('jogador sai; não remove outros; mestre remove', async () => {
    await assertFails(updateDoc(doc(db('ana'), 'campaigns/c1'), { members: arrayRemove('gm') }))
    await assertFails(updateDoc(doc(db('ana'), 'campaigns/c1'), { name: 'hackeado' }))
    await assertSucceeds(updateDoc(doc(db('ana'), 'campaigns/c1'), { members: arrayRemove('ana') }))
    await assertSucceeds(updateDoc(doc(db('gm'), 'campaigns/c1'), { name: 'Nova' }))
  })
  it('log: membro escreve com o próprio uid; estranho não lê', async () => {
    await assertSucceeds(addDoc(collection(db('ana'), 'campaigns/c1/log'), { uid: 'ana', text: 'oi' }))
    await assertFails(addDoc(collection(db('ana'), 'campaigns/c1/log'), { uid: 'gm', text: 'finge' }))
    await assertFails(getDocs(collection(db('bob'), 'campaigns/c1/log')))
  })
  it('anotações privadas e cenas: só o mestre escreve', async () => {
    await assertSucceeds(setDoc(doc(db('gm'), 'campaigns/c1/private/gm'), { notes: 'x' }))
    await assertFails(getDoc(doc(db('ana'), 'campaigns/c1/private/gm')))
    await assertFails(setDoc(doc(db('ana'), 'campaigns/c1/board/s1'), { name: 'x' }))
    await assertSucceeds(setDoc(doc(db('gm'), 'campaigns/c1/board/s1'), { name: 'x' }))
  })
  it('tokens: jogador move o seu, não o dos outros', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'campaigns/c1/tokens/t1'), { ownerUid: 'ana', x: 0, y: 0 })
      await setDoc(doc(ctx.firestore(), 'campaigns/c1/tokens/t2'), { ownerUid: 'gm', x: 0, y: 0 })
    })
    await assertSucceeds(updateDoc(doc(db('ana'), 'campaigns/c1/tokens/t1'), { x: 2 }))
    await assertFails(updateDoc(doc(db('ana'), 'campaigns/c1/tokens/t2'), { x: 2 }))
    await assertSucceeds(updateDoc(doc(db('gm'), 'campaigns/c1/tokens/t1'), { x: 3 }))
  })
})

describe('homebrew', () => {
  it('privado só o dono; público todos; listar públicos funciona', async () => {
    await assertFails(getDoc(doc(db('bob'), 'homebrew/h1')))
    await assertSucceeds(getDoc(doc(db('bob'), 'homebrew/h2')))
    await assertSucceeds(getDocs(query(collection(db('bob'), 'homebrew'), where('public', '==', true), where('type', '==', 'ritual'))))
    await assertFails(getDocs(query(collection(db('bob'), 'homebrew'), where('type', '==', 'ritual'))))
    await assertFails(updateDoc(doc(db('bob'), 'homebrew/h2'), { name: 'x' }))
    await assertFails(deleteDoc(doc(db('bob'), 'homebrew/h2')))
  })
})

describe('imagens', () => {
  const img = 'data:image/webp;base64,UklGRhIAAABXRUJQVlA4TAYAAAAvAAAAAAfQ//73v/+BiOh/AAA='
  it('logado cria a própria; qualquer um abre pelo id; ninguém lista', async () => {
    const ref = await assertSucceeds(addDoc(collection(db('ana'), 'images'), { uid: 'ana', data: img }))
    await assertSucceeds(getDoc(doc(db(null), `images/${ref.id}`)))
    await assertFails(getDocs(collection(db('ana'), 'images')))
    await assertFails(deleteDoc(doc(db('bob'), `images/${ref.id}`)))
    await assertSucceeds(deleteDoc(doc(db('ana'), `images/${ref.id}`)))
  })
  it('recusa texto que não é imagem, imagem de outro e arquivo grande', async () => {
    await assertFails(addDoc(collection(db('ana'), 'images'), { uid: 'ana', data: 'javascript:alert(1)' }))
    await assertFails(addDoc(collection(db('ana'), 'images'), { uid: 'bob', data: img }))
    await assertFails(addDoc(collection(db(null), 'images'), { uid: 'x', data: img }))
    await assertFails(addDoc(collection(db('ana'), 'images'), { uid: 'ana', data: 'data:image/webp;base64,' + 'A'.repeat(820000) }))
  })
})

describe('compêndio do grupo', () => {
  const setup = () => env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore()
    await setDoc(doc(d, 'config/group'), { admins: ['gm'], members: ['gm', 'ana'] })
    await setDoc(doc(d, 'compendium/ritual-1'), { type: 'ritual', json: '[]' })
  })
  it('só o grupo lê o compêndio; ninguém escreve pelo site', async () => {
    await setup()
    await assertSucceeds(getDocs(collection(db('ana'), 'compendium')))
    await assertSucceeds(getDoc(doc(db('gm'), 'compendium/ritual-1')))
    await assertFails(getDocs(collection(db('bob'), 'compendium')))
    await assertFails(getDoc(doc(db(null), 'compendium/ritual-1')))
    await assertFails(setDoc(doc(db('gm'), 'compendium/ritual-2'), { type: 'ritual', json: '[]' }))
  })
  it('sem grupo configurado ninguém lê', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'compendium/ritual-1'), { type: 'ritual', json: '[]' }))
    await assertFails(getDoc(doc(db('gm'), 'compendium/ritual-1')))
  })
  it('administrador gerencia até 10 pessoas; os outros não mexem', async () => {
    await setup()
    await assertSucceeds(getDoc(doc(db('bob'), 'config/group')))
    await assertFails(updateDoc(doc(db('ana'), 'config/group'), { members: arrayUnion('bob') }))
    await assertFails(updateDoc(doc(db('bob'), 'config/group'), { members: arrayUnion('bob') }))
    await assertFails(updateDoc(doc(db('ana'), 'config/group'), { admins: ['ana'] }))
    await assertSucceeds(updateDoc(doc(db('gm'), 'config/group'), { members: arrayUnion('bob') }))
    await assertFails(updateDoc(doc(db('gm'), 'config/group'), { members: ['gm', ...Array.from({ length: 10 }, (_, i) => `p${i}`)] }))
    await assertFails(updateDoc(doc(db('gm'), 'config/group'), { members: ['ana'] }))
    await assertFails(updateDoc(doc(db('gm'), 'config/group'), { admins: ['gm', 'ana'] }))
    await assertFails(setDoc(doc(db('bob'), 'config/other'), { admins: ['bob'] }))
  })
})
