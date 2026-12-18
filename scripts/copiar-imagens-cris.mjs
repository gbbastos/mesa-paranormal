#!/usr/bin/env node
// Copia para o seu banco as imagens que ainda apontam para o site antigo
// (fotos das fichas, capas de campanha, fundos de cena, tokens, ameaças…),
// para elas não sumirem quando ele sair do ar.
//
//   node scripts/copiar-imagens-cris.mjs [--projeto ID] [--simular]
//
// O navegador não consegue fazer isso (o armazenamento do site antigo não
// permite), por isso roda no Cloud Shell, com o login do dono do projeto.
// Cada imagem é reduzida (WebP, até 1600 px) para caber no limite do Firestore,
// guardada em images/{id} e o campo passa a usar "img:{id}", como num envio pelo site.
// Pode rodar quantas vezes quiser: o que já foi copiado não é baixado de novo.
import crypto from 'node:crypto'
import sharp from 'sharp'
import { conectar, projetoPadrao, valor } from './lib/firestore-rest.mjs'

const args = process.argv.slice(2)
const opt = (nome) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : undefined }
const SIMULAR = args.includes('--simular')
const PROJETO = opt('--projeto') || process.env.GCLOUD_PROJECT || projetoPadrao()
const { api, DOCS, nomeDoc, todos, EMU } = conectar(PROJETO)

// Coleções do site com imagens (em qualquer nível: board e tokens ficam dentro das campanhas).
const COLECOES = ['characters', 'campaigns', 'board', 'tokens', 'combats', 'homebrew']
const LIMITE = 780000 // tamanho máximo do texto data:… (a regra aceita até 800 mil caracteres)

export const ehDoSiteAntigo = (s) => typeof s === 'string' && /^https?:\/\//.test(s) && (
  /firebasestorage\.googleapis\.com\/v0\/b\/cris-ordem-paranormal/.test(s) ||
  /storage\.googleapis\.com\/cris-ordem-paranormal/.test(s) ||
  /^https?:\/\/(www\.)?crisordemparanormal\.com\//.test(s))

// Troca, em qualquer profundidade, as URLs do site antigo; devolve os campos de topo alterados.
async function trocar(v, troca) {
  if (typeof v === 'string') return ehDoSiteAntigo(v) ? ((await troca(v)) ?? v) : v
  if (Array.isArray(v)) { const out = []; for (const x of v) out.push(await trocar(x, troca)); return out }
  if (v && typeof v === 'object') { const out = {}; for (const [k, x] of Object.entries(v)) out[k] = await trocar(x, troca); return out }
  return v
}

export async function reduzir(buf) {
  for (const [lado, q] of [[1600, 82], [1280, 75], [1024, 70], [768, 65], [512, 60]]) {
    const out = await sharp(buf, { animated: false }).rotate().resize(lado, lado, { fit: 'inside', withoutEnlargement: true }).webp({ quality: q }).toBuffer()
    const url = 'data:image/webp;base64,' + out.toString('base64')
    if (url.length < LIMITE) return url
  }
  return null
}

const idNovo = () => crypto.randomBytes(15).toString('base64url').slice(0, 20)

async function main() {
  if (!PROJETO) throw new Error('Não sei qual é o projeto. Use --projeto SEU_PROJETO.')
  console.log(`Procurando imagens do site antigo no projeto ${PROJETO}${EMU ? ' (emulador)' : ''}${SIMULAR ? ' — só simulando' : ''}…`)
  const copiadas = new Map() // url -> img:id
  const falhas = new Map()
  let docsAlterados = 0

  async function copiar(url, dono) {
    if (copiadas.has(url)) return copiadas.get(url)
    if (falhas.has(url)) return null
    try {
      const r = await fetch(url)
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const data = await reduzir(Buffer.from(await r.arrayBuffer()))
      if (!data) throw new Error('imagem grande demais mesmo reduzida')
      let ref = 'img:(simulação)'
      if (!SIMULAR) {
        const id = idNovo()
        await api(`${DOCS()}:commit`, 'POST', { writes: [{ update: { name: nomeDoc(`images/${id}`), fields: valor({ uid: dono, data, createdAt: new Date() }).mapValue.fields } }] })
        ref = 'img:' + id
      }
      copiadas.set(url, ref)
      return ref
    } catch (e) {
      falhas.set(url, e.message)
      return null
    }
  }

  for (const col of COLECOES) {
    const docs = await todos(col)
    let n = 0
    for (const d of docs) {
      const dono = d.dados.uid || d.dados.gmUid || d.dados.ownerUid || 'importacao'
      const mudou = {}
      for (const [campo, v] of Object.entries(d.dados)) {
        if (!JSON.stringify(v ?? null).match(/cris-ordem-paranormal|crisordemparanormal\.com/)) continue
        const novo = await trocar(v, (url) => copiar(url, dono))
        if (JSON.stringify(novo) !== JSON.stringify(v)) mudou[campo] = novo
      }
      const campos = Object.keys(mudou)
      if (!campos.length) continue
      if (!SIMULAR) {
        await api(`${DOCS()}:commit`, 'POST', {
          writes: [{
            update: { name: d.nome, fields: Object.fromEntries(campos.map((k) => [k, valor(mudou[k])])) },
            updateMask: { fieldPaths: campos.map((k) => (/^[A-Za-z_][A-Za-z_0-9]*$/.test(k) ? k : '`' + k.replace(/[`\\]/g, '\\$&') + '`')) },
            currentDocument: { exists: true },
          }],
        })
      }
      n++; docsAlterados++
    }
    console.log(`  ${col}: ${docs.length} documento(s), ${n} atualizado(s)`)
  }
  console.log(`\n${copiadas.size} imagem(ns) copiada(s), ${docsAlterados} documento(s) atualizado(s).`)
  if (falhas.size) {
    console.log(`${falhas.size} imagem(ns) não puderam ser copiadas (ficam apontando para o site antigo):`)
    for (const [u, m] of falhas) console.log(`  - ${m}: ${u.slice(0, 120)}`)
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error('\nErro:', e.message); process.exit(1) })
}
