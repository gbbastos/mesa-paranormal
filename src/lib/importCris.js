// Converte o backup do site antigo (gerado por exportar-dados-cris.js) para o formato deste app.
import { blankSheet, computeStats, SKILL_BY_LABEL, CLASSES, uid, automationFor } from '../game/rules.js'

const ATTR = { dex: 'agi', str: 'for', int: 'int', pre: 'pre', con: 'vig' }
const n = (v, d = 0) => { const x = parseFloat(v); return Number.isFinite(x) ? x : d }

export function stripHtml(html) {
  if (!html) return ''
  return String(html)
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|h\d|div)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function mapAttributes(a = {}) {
  const out = { agi: 1, for: 1, int: 1, pre: 1, vig: 1 }
  for (const [k, v] of Object.entries(a)) if (ATTR[k]) out[ATTR[k]] = n(v)
  return out
}

function damageFormula(damage) {
  if (!damage) return ''
  if (typeof damage === 'string') return damage
  if (Array.isArray(damage)) return damage.map((d) => d.value).filter(Boolean).join('+')
  return ''
}

function dmgTypes(damage) {
  if (!Array.isArray(damage)) return ''
  const t = [...new Set(damage.map((d) => d.damageType).filter(Boolean))]
  return t.length ? `dano de ${t.map((x) => x.toLowerCase()).join('/')}` : ''
}

function mapAttack(a) {
  const dmg = Array.isArray(a.damage) ? a.damage : []
  return {
    id: uid(),
    name: a.name || 'Ataque',
    skill: /dist|alcance|curto|médio|longo|extremo/i.test(a.range || '') && !/corpo/i.test(a.range || '') ? 'pontaria' : 'luta',
    bonus: 0,
    damage: damageFormula(a.damage) || '1d4',
    damageType: dmg[0]?.damageType ? dmg[0].damageType[0].toUpperCase() + dmg[0].damageType.slice(1) : '',
    critRange: n(a.criticalRange, 20),
    critMult: n(a.criticalMult, 2),
    range: a.range || '',
    ammo: a.ammo || '',
    notes: stripHtml(a.description),
  }
}

export function convertCharacter(c, uidOwner) {
  const s = blankSheet(uidOwner)
  s.name = c.name || 'Sem nome'
  s.player = c.player || ''
  s.imageUrl = absUrl(c.sheetPictureURL)
  s.origin = c.backgroundName || ''
  const clsKey = Object.keys(CLASSES).find((k) => CLASSES[k].label === (c.statsClass || c.className))
  s.className = clsKey || 'personalizada'
  s.trilha = c.trail || c.trilha || c.path || ''
  s.nex = Math.max(5, Math.min(99, Math.round(n(String(c.nex).replace('%', ''), 5))))
  s.prestige = n(c.prestigePoints)
  s.useDetermination = !!(c.isPdOn || c.isSobrevivendoAoHorror)
  s.attributes = mapAttributes(c.attributes)

  for (const sk of Array.isArray(c.skills) ? c.skills : []) {
    const key = SKILL_BY_LABEL[String(sk.name || '').toLowerCase()]
    if (!key) continue
    s.skills[key] = { training: n(sk.trainingDegree), bonus: n(sk.otherBonus) }
  }

  s.resistances = typeof c.resistances === 'string' ? c.resistances : ''
  const res = c.resistencias && typeof c.resistencias === 'object' ? Object.entries(c.resistencias).map(([k, v]) => `${k} ${v}`).join(', ') : ''
  if (res) s.resistances = [s.resistances, res].filter(Boolean).join('; ')
  s.proficiencies = stripHtml(c.proficiencies)
  s.attacks = (c.attacks || []).map(mapAttack)
  s.abilities = (c.powers || []).map((p) => ({
    id: uid(), name: p.name || 'Poder', source: p.type || p.source?.label || '', cost: n(p.cost), description: stripHtml(p.description),
    auto: !!(p.hasAutomation && p.isAutomationOn && automationFor(p.name)),
  }))
  s.rituals = (c.rituals || []).map((r) => ({
    id: uid(), name: r.name || 'Ritual', element: r.element || 'Conhecimento', circle: n(r.circle, 1),
    cost: n(r.cost, [0, 1, 3, 6, 10][n(r.circle, 1)] || 1), execution: r.execution || '', range: r.range || '',
    target: r.target || r.area || '', duration: r.duration || '', resistance: r.save || r.resistance || '',
    damage: damageFormula(r.damage) || '', description: stripHtml(r.description),
  }))
  s.inventory = (c.inventory || []).map((i) => ({
    id: uid(), name: i.name || 'Item', category: ['0', 'I', 'II', 'III', 'IV'].includes(String(i.category)) ? String(i.category) : '0',
    space: n(i.slots ?? i.space, 1), quantity: n(i.quantity, 1), defense: n(i.defense), equipped: !!i.equipped,
    description: stripHtml(i.description),
  }))
  s.description = {
    appearance: c.description?.physical || '', personality: c.description?.personal || '',
    history: c.description?.history || '', goal: c.description?.goal || '', notes: c.description?.anotation || '',
  }
  s.deathMarks = (c.deathMarks || []).filter(Boolean).length
  s.madnessMarks = (c.madnessMarks || []).filter(Boolean).length
  s.shareStream = !c.private
  s.gmCanEdit = c.canDMEdit !== false

  // O site antigo guardava os máximos já prontos; a diferença vira bônus manual
  // para os valores ficarem iguais aos de antes.
  const calc = computeStats(s)
  const old = { pv: c.maxPv, pe: c.maxPe, san: c.maxSan, pd: c.maxPd }
  for (const k of ['pv', 'pe', 'san', 'pd']) {
    if (old[k] != null && n(old[k]) > 0) s.stats[k].bonus = n(old[k]) - calc[k]
  }
  s.stats.defense.bonus = n(c.bonusDefense) + n(c.protectionDefense)
  s.stats.movement.bonus = n(c.movement, 9) - 9
  s.stats.pv.current = n(c.currentPv, calc.pv)
  s.stats.pe.current = n(c.currentPe, calc.pe)
  s.stats.san.current = n(c.currentSan, calc.san)
  s.stats.pd.current = n(c.currentPd, calc.pd)
  return s
}

const LABELS = { balistico: 'Balístico', 'balístico': 'Balístico', perfuracao: 'Perfuração', 'perfuração': 'Perfuração', quimico: 'Químico', 'químico': 'Químico', eletricidade: 'Eletricidade', mental: 'Mental' }
const cap = (s) => { const t = String(s || '').trim(); return LABELS[t.toLowerCase()] || (t ? t[0].toUpperCase() + t.slice(1) : '') }
const capList = (l) => (Array.isArray(l) ? l : []).map(cap).filter(Boolean).join(', ')

export function convertCreature(c) {
  const sk = c.skills || {}
  const skillText = Object.entries(sk).map(([k, v]) => `${{ perception: 'Percepção', initiative: 'Iniciativa', fortitude: 'Fortitude', reflex: 'Reflexos', will: 'Vontade' }[k] || k} ${v.rollNumber || 1}d20+${v.rollBonus || 0}`).join(', ')
  const extra = (c.extraSkills || []).map((e) => `${e.name} ${e.rollNumber || 1}d20+${e.rollBonus || 0}`).join(', ')
  const actions = []
  for (const a of c.actions || []) {
    if (a.attacks?.length) {
      for (const at of a.attacks) {
        actions.push({
          id: uid(), name: `${a.name}: ${at.name}`, test: `${at.rollNumber || 1}d20kh1+${at.rollBonus || 0}`,
          damage: damageFormula(at.damage), description: [a.type ? `Ação ${a.type}` : '', at.numberOfAttacks > 1 ? `${at.numberOfAttacks} ataques` : '', at.range, dmgTypes(at.damage), stripHtml(a.description)].filter(Boolean).join(' · '),
        })
      }
    } else actions.push({ id: uid(), name: a.name, test: '', damage: '', description: [a.type ? `Ação ${a.type}` : '', stripHtml(a.description)].filter(Boolean).join(' · ') })
  }
  for (const at of c.attacks || []) {
    actions.push({ id: uid(), name: at.name, test: `${at.rollNumber || 1}d20kh1+${at.rollBonus || 0}`, damage: damageFormula(at.damage), description: at.range || '' })
  }
  const pp = c.presencaPerturbadora || {}
  const res = c.resistencias && typeof c.resistencias === 'object' ? Object.entries(c.resistencias).map(([k, v]) => `${cap(k)} ${v}`).join(', ') : ''
  const ppDano = pp.dice || pp.dano || pp.damage || ''
  const abilities = [
    c.perceptionType ? `Sentidos: ${c.perceptionType}` : '',
    typeof c.enigmaDoMedo === 'string' && c.enigmaDoMedo ? `Enigma do Medo: ${stripHtml(c.enigmaDoMedo)}` : '',
    ...(c.powers || []).map((p) => `${p.name}: ${stripHtml(p.description)}`),
  ].filter(Boolean)
  return {
    name: c.name || 'Ameaça',
    data: {
      element: cap(c.element || c.type || ''), vd: n(c.vd), kind: c.creatureType || '', size: c.creatureSize || '',
      pv: n(c.pvMax ?? c.pv), defense: n(c.defense, 10), initiative: n(sk.initiative?.rollBonus),
      perception: sk.perception ? n(sk.perception.rollBonus) : null,
      movement: [c.movement ? `${c.movement}m` : '', ...(c.altMovements || []).map((m) => `${m.title} ${m.value}m`)].filter(Boolean).join(', '),
      presence: pp.dt ? [`DT ${pp.dt}`, ppDano ? `${ppDano} de dano mental` : '', pp.nex ? `NEX ${pp.nex}% imune` : ''].filter(Boolean).join(', ') : '',
      resistances: res, vulnerabilities: capList(c.vulnerabilidades),
      immunities: [capList(c.imunidades), typeof c.imunidadesAditional === 'string' ? c.imunidadesAditional : ''].filter(Boolean).join(', '),
      skills: [skillText, extra].filter(Boolean).join(', '),
      abilities: abilities.join('\n\n'),
      description: stripHtml(c.description), imageUrl: absUrl(c.sheetPictureURL || c.fullPictureURL),
      attributes: mapAttributes(c.attributes), actions,
    },
  }
}

export function convertHomebrew(kind, h) {
  if (kind === 'homebrewCreatures') return { type: 'creature', ...convertCreature(h) }
  if (kind === 'homebrewRituals') {
    return { type: 'ritual', name: h.name || 'Ritual', data: {
      element: h.element || 'Conhecimento', circle: n(h.circle, 1), cost: n(h.cost, 1), execution: h.execution || '', range: h.range || '',
      target: h.target || '', duration: h.duration || '', resistance: h.save || '', damage: damageFormula(h.damage), description: stripHtml(h.description),
    } }
  }
  if (kind === 'homebrewItems') {
    return { type: 'item', name: h.name || 'Item', data: {
      category: ['0', 'I', 'II', 'III', 'IV'].includes(String(h.category)) ? String(h.category) : '0', space: n(h.slots, 1),
      defense: n(h.defense), damage: damageFormula(h.damage), damageType: '', description: stripHtml(h.description),
    } }
  }
  return { type: 'ability', name: h.name || 'Poder', data: { source: h.type || '', cost: n(h.cost), prerequisites: h.prerequisites || '', description: stripHtml(h.description) } }
}

// Lê o arquivo de backup e devolve o que dá para importar.
export function parseBackup(json) {
  const b = typeof json === 'string' ? JSON.parse(json) : json
  if (!b || (!b.characters && !b.campaigns)) throw new Error('Arquivo não parece um backup do site antigo.')
  const mine = b.characters || []
  const ownIds = new Set(mine.map((c) => c._id))
  // Fichas de campanhas onde a pessoa é mestre também vêm no backup (de outros jogadores).
  const others = []
  for (const camp of b.campaigns || []) for (const c of camp._characters || []) if (!ownIds.has(c._id)) others.push(c)
  const hb = []
  for (const k of ['homebrewRituals', 'homebrewItems', 'homebrewPowers', 'homebrewCreatures']) for (const h of b[k] || []) hb.push({ kind: k, raw: h })
  return { characters: mine, otherCharacters: others, homebrew: hb, campaigns: b.campaigns || [], user: b.user, uid: b.uid || b.user?._id }
}

// --- Campanhas: log, cenas da mesa virtual, combates e fichas de investigação

const CRIS = 'https://crisordemparanormal.com'
// Imagens com caminho relativo eram do próprio site antigo.
export const absUrl = (u) => (typeof u === 'string' && u.startsWith('/') ? CRIS + u : (u || ''))

// Mensagens do log (as últimas `limit`); rolagens secretas ficam de fora.
export function convertLog(logDoc, limit = 200) {
  const msgs = Array.isArray(logDoc?.campaignLogMessages) ? logDoc.campaignLogMessages : []
  const out = []
  for (const m of msgs) {
    if (!m || m.isPrivate) continue
    const at = n(m.timestamp, 0) > 0 ? new Date(n(m.timestamp)) : null
    const c = m.content
    const base = { author: typeof m.sender === 'string' ? m.sender : (m.sender?.name || 'Alguém'), characterId: null, createdAt: at }
    if (m.contentType === 'attackRoll' && c && typeof c === 'object') {
      out.push({
        ...base, kind: 'roll', label: `Ataque: ${c.title || ''}`.trim(), formula: c.attackNotation || c.notation || '',
        total: n(c.totalAttack), text: stripHtml(c.attackTooltip || c.output || ''), crit: !!c.critical, fumble: false,
        damage: { formula: c.damageNotation || '', total: n(c.totalDamage), text: stripHtml(c.damageTooltip || ''), type: '' },
      })
    } else if (c && typeof c === 'object') {
      out.push({
        ...base, kind: 'roll', label: c.title || '', formula: c.notation || '', total: n(c.total),
        text: stripHtml(c.output || ''), crit: false, fumble: false,
      })
    } else if (typeof c === 'string' && c.trim()) {
      out.push({ ...base, kind: 'text', text: stripHtml(c) })
    }
  }
  return out.slice(-limit)
}

// Cenas: o site antigo posicionava tokens livremente em pixels; aqui viram casas da grade,
// mantendo a disposição relativa.
export function convertScenes(vtt, { cols = 20, rows = 14 } = {}) {
  const cenas = Array.isArray(vtt?.cenas) ? vtt.cenas : []
  const scenes = cenas.map((c, i) => {
    const toks = (c.tokens || []).filter((t) => t && t.styles)
    const xs = toks.map((t) => n(t.styles.x)), ys = toks.map((t) => n(t.styles.y))
    const minX = Math.min(...xs, 0), maxX = Math.max(...xs, 1), minY = Math.min(...ys, 0), maxY = Math.max(...ys, 1)
    const scale = Math.max((maxX - minX) / (cols - 1), (maxY - minY) / (rows - 1), 76)
    const used = new Set()
    const tokens = toks.map((t) => {
      let x = Math.max(0, Math.min(cols - 1, Math.round((n(t.styles.x) - minX) / scale)))
      let y = Math.max(0, Math.min(rows - 1, Math.round((n(t.styles.y) - minY) / scale)))
      for (let k = 0; used.has(`${x},${y}`) && k < cols * rows; k++) { x = (x + 1) % cols; if (x === 0) y = (y + 1) % rows }
      used.add(`${x},${y}`)
      return { name: t.name || '', imageUrl: absUrl(t.imgURL), x, y, size: 1 }
    })
    return { key: c.id || String(i), name: c.name || `Cena ${i + 1}`, backgroundUrl: absUrl(c.imgURL), cols, rows, order: i, tokens }
  })
  return { scenes, activeKey: vtt?.currentPlayersCena || vtt?.currentCena || scenes[0]?.key || null }
}

// Combates salvos: as ameaças viram participantes (ocultos, como ao montar um encontro).
export function convertCombats(combats) {
  return (Array.isArray(combats) ? combats : []).map((cb, i) => ({
    name: cb.name || `Combate ${i + 1}`,
    creatures: (cb.creatures || []).map((cr) => ({ raw: cr, initiative: cr.initiativeValue != null && cr.initiativeValue !== '' ? n(cr.initiativeValue) : null })),
  }))
}

// Fichas de investigação viram texto nas anotações do mestre.
export function investigationNotes(camp) {
  const sheets = Array.isArray(camp?.investigationSheets) ? camp.investigationSheets : []
  return sheets.map((s) => [
    `## ${s.name || 'Investigação'}`,
    s.summary && `Resumo: ${stripHtml(s.summary)}`, s.goal && `Objetivo: ${stripHtml(s.goal)}`,
    s.questions && `Perguntas: ${stripHtml(s.questions)}`, s.clues && `Pistas: ${stripHtml(s.clues)}`,
  ].filter(Boolean).join('\n')).join('\n\n')
}
