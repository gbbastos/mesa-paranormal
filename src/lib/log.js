import { backend } from '../backend/index.js'
import { roll, naturalD20 } from '../game/dice.js'

export const LOG_LIMIT = 200

// Rola e (se houver campanha) grava no log da campanha.
export async function rollAndLog({ campaignId, formula, label = '', attrs, author, characterId = null, uid, kind = 'roll', critRange = 20, extra = {} }) {
  const r = roll(formula, attrs)
  const nat = naturalD20(r)
  const entry = {
    kind, uid, author, characterId, label,
    formula: r.formula, total: r.total, text: r.text,
    crit: nat != null && nat >= critRange, fumble: nat === 1,
    createdAt: backend.now(), ...extra,
  }
  if (campaignId) await backend.create(`campaigns/${campaignId}/log`, entry)
  return { ...r, ...entry, createdAt: Date.now() }
}

export async function postMessage({ campaignId, text, author, uid, characterId = null }) {
  if (!campaignId || !text.trim()) return
  await backend.create(`campaigns/${campaignId}/log`, {
    kind: 'text', uid, author, characterId, text: text.trim(), createdAt: backend.now(),
  })
}

// Mantém só as últimas LOG_LIMIT mensagens (o mestre faz a limpeza).
export async function trimLog(campaignId) {
  const all = await backend.list(`campaigns/${campaignId}/log`, { orderBy: ['createdAt', 'desc'] })
  const old = all.slice(LOG_LIMIT).map((m) => `campaigns/${campaignId}/log/${m.id}`)
  if (old.length) await backend.removeMany(old)
  return old.length
}
