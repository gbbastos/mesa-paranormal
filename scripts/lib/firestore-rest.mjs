// Acesso ao Firestore do projeto pela API REST, com o login do gcloud (Cloud Shell)
// ou, nos testes, pelo emulador (FIRESTORE_EMULATOR_HOST). Quem usa o login do dono
// do projeto passa por cima das regras de segurança: só use em scripts do dono.
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'

export function projetoPadrao() {
  try { return JSON.parse(fs.readFileSync(new URL('../../.firebaserc', import.meta.url), 'utf8')).projects.default } catch { return undefined }
}

export function gcloud(...a) {
  return execFileSync('gcloud', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

// Valores no formato da API REST do Firestore.
export function valor(v) {
  if (v === null || v === undefined) return { nullValue: null }
  if (typeof v === 'string') return { stringValue: v }
  if (typeof v === 'boolean') return { booleanValue: v }
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }
  if (Array.isArray(v)) return { arrayValue: { values: v.map(valor) } }
  if (v instanceof Date) return { timestampValue: v.toISOString() }
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, valor(x)])) } }
}
export function ler(v) {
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

export function conectar(PROJETO) {
  const EMU = process.env.FIRESTORE_EMULATOR_HOST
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
      const e = new Error((Array.isArray(json) ? json[0] : json).error?.message || `HTTP ${r.status}`)
      e.status = r.status
      throw e
    }
    return json
  }
  const nomeDoc = (rel) => `projects/${PROJETO}/databases/(default)/documents/${rel}`
  // Todos os documentos de uma coleção (em qualquer nível, ex.: "tokens" de todas as campanhas).
  async function todos(colecao) {
    const r = await api(`${DOCS()}:runQuery`, 'POST', { structuredQuery: { from: [{ collectionId: colecao, allDescendants: true }] } })
    return r.filter((x) => x.document).map((x) => ({
      nome: x.document.name,
      caminho: x.document.name.split('/documents/')[1],
      dados: ler({ mapValue: { fields: x.document.fields || {} } }),
      campos: x.document.fields || {},
    }))
  }
  return { EMU, PROJETO, token, DOCS, api, nomeDoc, todos }
}
