#!/usr/bin/env node
// Monta o compêndio do grupo a partir do site antigo e envia para o Firestore do seu projeto.
//
//   node scripts/compendio/importar.mjs [--projeto ID] [--arquivo caminho.json] [--so-baixar] [--admin-uid UID]
//
// Sem --arquivo, baixa do site antigo e guarda uma cópia em ~/compendio-cris.json
// (fora do repositório). Com --arquivo, usa essa cópia (serve se o site antigo sair do ar).
// O envio usa o login do gcloud (Cloud Shell) e só o grupo (até 10 pessoas) consegue ler.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { baixarDados, montarCompendio, dividirEmPartes } from './extrair.mjs'

const args = process.argv.slice(2)
const opt = (nome) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : undefined }
const flag = (nome) => args.includes(nome)
const COPIA = path.join(os.homedir(), 'compendio-cris.json')

function projetoPadrao() {
  try { return JSON.parse(fs.readFileSync(new URL('../../.firebaserc', import.meta.url), 'utf8')).projects.default } catch { return undefined }
}
const PROJETO = opt('--projeto') || process.env.GCLOUD_PROJECT || projetoPadrao()
const EMU = process.env.FIRESTORE_EMULATOR_HOST
const EMU_AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST

function gcloud(...a) {
  return execFileSync('gcloud', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

let tokenCache
function token() {
  if (EMU) return 'owner'
  if (!tokenCache) {
    try { tokenCache = gcloud('auth', 'print-access-token') } catch {
      throw new Error('Não consegui o login do gcloud. Rode isto no Cloud Shell do seu projeto (ou faça "gcloud auth login").')
    }
  }
  return tokenCache
}

const DOCS = () => `${EMU ? `http://${EMU}` : 'https://firestore.googleapis.com'}/v1/projects/${PROJETO}/databases/(default)/documents`

async function api(url, metodo = 'GET', corpo) {
  const r = await fetch(url, {
    method: metodo,
    headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/json', ...(EMU ? {} : { 'x-goog-user-project': PROJETO }) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })
  const txt = await r.text()
  const json = txt ? JSON.parse(txt) : {}
  if (!r.ok) {
    const e = new Error(json.error?.message || `HTTP ${r.status}`)
    e.status = r.status
    throw e
  }
  return json
}

// Valores no formato da API REST do Firestore.
function valor(v) {
  if (v === null || v === undefined) return { nullValue: null }
  if (typeof v === 'string') return { stringValue: v }
  if (typeof v === 'boolean') return { booleanValue: v }
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }
  if (Array.isArray(v)) return { arrayValue: { values: v.map(valor) } }
  if (v instanceof Date) return { timestampValue: v.toISOString() }
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, valor(x)])) } }
}
function ler(v) {
  if (!v) return undefined
  if ('stringValue' in v) return v.stringValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('doubleValue' in v) return v.doubleValue
  if ('booleanValue' in v) return v.booleanValue
  if ('nullValue' in v) return null
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(ler)
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, ler(x)]))
  if ('timestampValue' in v) return v.timestampValue
  return undefined
}
const nomeDoc = (rel) => `projects/${PROJETO}/databases/(default)/documents/${rel}`

async function obterCompendio() {
  const arq = opt('--arquivo')
  if (arq) {
    console.log(`Usando a cópia salva em ${arq}`)
    return JSON.parse(fs.readFileSync(arq, 'utf8'))
  }
  console.log('Baixando o conteúdo do site antigo…')
  const comp = montarCompendio(await baixarDados(console.log))
  fs.writeFileSync(COPIA, JSON.stringify(comp))
  console.log(`Cópia guardada em ${COPIA} (fora do repositório; não publique esse arquivo).`)
  return comp
}

async function descobrirAdmin() {
  const dado = opt('--admin-uid')
  if (dado) return dado
  let email
  if (EMU) email = process.env.ADMIN_EMAIL
  else { try { email = gcloud('config', 'get-value', 'account') } catch { /* sem gcloud */ } }
  if (!email) return null
  const base = EMU_AUTH ? `http://${EMU_AUTH}/identitytoolkit.googleapis.com` : 'https://identitytoolkit.googleapis.com'
  try {
    const r = await api(`${base}/v1/projects/${PROJETO}/accounts:lookup`, 'POST', { email: [email] })
    return r.users?.[0]?.localId || null
  } catch (e) {
    console.log(`  (não consegui procurar a conta pelo e-mail: ${e.message})`)
    return null
  }
}

async function configurarGrupo() {
  const caminho = `${DOCS()}/config/group`
  let atual = null
  try { atual = await api(caminho) } catch (e) { if (e.status !== 404) throw e }
  const dados = atual ? ler({ mapValue: { fields: atual.fields || {} } }) : null
  if (dados?.admins?.length) {
    console.log(`Grupo já existe: ${dados.members?.length || 0} de 10 pessoas. Gerencie na página Compêndio do site.`)
    return
  }
  const admin = await descobrirAdmin()
  if (!admin) {
    console.log('\nNão achei a sua conta no site. Entre no site uma vez com a mesma conta Google')
    console.log('e rode o comando de novo. Ou passe o seu código, que aparece na página Compêndio:')
    console.log('  bash scripts/importar-compendio.sh --admin-uid SEU_CODIGO')
    return
  }
  const members = [...new Set([admin, ...(dados?.members || [])])].slice(0, 10)
  await api(`${DOCS()}:commit`, 'POST', { writes: [{ update: { name: nomeDoc('config/group'), fields: valor({ admins: [admin], members }).mapValue.fields } }] })
  console.log('Você ficou como administrador do grupo. Adicione os amigos na página Compêndio do site.')
}

async function main() {
  if (!PROJETO) throw new Error('Não sei qual é o projeto. Use --projeto SEU_PROJETO.')
  const comp = await obterCompendio()
  const resumo = Object.entries(comp).map(([k, v]) => `${v.length} ${k}`).join(', ')
  console.log(`Compêndio: ${resumo}`)
  if (flag('--so-baixar')) return

  console.log(`\nEnviando para o projeto ${PROJETO}${EMU ? ' (emulador)' : ''}…`)
  const partes = dividirEmPartes(comp)
  const agora = new Date()
  for (const p of partes) {
    await api(`${DOCS()}:commit`, 'POST', {
      writes: [{ update: { name: nomeDoc(`compendium/${p.id}`), fields: valor({ type: p.type, count: p.items.length, json: JSON.stringify(p.items), updatedAt: agora }).mapValue.fields } }],
    })
    console.log(`  ${p.id}: ${p.items.length} itens`)
  }
  // Remove partes antigas que não existem mais.
  const ids = new Set(partes.map((p) => p.id))
  const existentes = await api(`${DOCS()}/compendium?pageSize=300&mask.fieldPaths=type`)
  const velhos = (existentes.documents || []).map((d) => d.name).filter((n) => !ids.has(n.split('/').pop()))
  if (velhos.length) await api(`${DOCS()}:commit`, 'POST', { writes: velhos.map((n) => ({ delete: n })) })

  await configurarGrupo()
  console.log('\nPronto! Abra o site e clique em Compêndio.')
}

main().catch((e) => {
  console.error(`\nErro: ${e.message}`)
  process.exit(1)
})
