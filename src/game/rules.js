// Regras mecânicas usadas pela ficha (números e listas; sem os textos dos livros).
// Tudo que é calculado aqui pode ser ajustado na ficha com um bônus manual.

export const ATTRIBUTES = [
  { key: 'agi', label: 'Agilidade', short: 'AGI' },
  { key: 'for', label: 'Força', short: 'FOR' },
  { key: 'int', label: 'Intelecto', short: 'INT' },
  { key: 'pre', label: 'Presença', short: 'PRE' },
  { key: 'vig', label: 'Vigor', short: 'VIG' },
]

export const SKILLS = [
  ['acrobacia', 'Acrobacia', 'agi'], ['adestramento', 'Adestramento', 'pre'], ['artes', 'Artes', 'pre'],
  ['atletismo', 'Atletismo', 'for'], ['atualidades', 'Atualidades', 'int'], ['ciencias', 'Ciências', 'int'],
  ['crime', 'Crime', 'agi'], ['diplomacia', 'Diplomacia', 'pre'], ['enganacao', 'Enganação', 'pre'],
  ['fortitude', 'Fortitude', 'vig'], ['furtividade', 'Furtividade', 'agi'], ['iniciativa', 'Iniciativa', 'agi'],
  ['intimidacao', 'Intimidação', 'pre'], ['intuicao', 'Intuição', 'pre'], ['investigacao', 'Investigação', 'int'],
  ['luta', 'Luta', 'for'], ['medicina', 'Medicina', 'int'], ['ocultismo', 'Ocultismo', 'int'],
  ['percepcao', 'Percepção', 'pre'], ['pilotagem', 'Pilotagem', 'agi'], ['pontaria', 'Pontaria', 'agi'],
  ['profissao', 'Profissão', 'int'], ['reflexos', 'Reflexos', 'agi'], ['religiao', 'Religião', 'pre'],
  ['sobrevivencia', 'Sobrevivência', 'int'], ['tatica', 'Tática', 'int'], ['tecnologia', 'Tecnologia', 'int'],
  ['vontade', 'Vontade', 'pre'],
].map(([key, label, attr]) => ({ key, label, attr }))

export const SKILL_BY_LABEL = Object.fromEntries(SKILLS.map((s) => [s.label.toLowerCase(), s.key]))

export const TRAINING = [
  { value: 0, label: 'Destreinado' },
  { value: 5, label: 'Treinado' },
  { value: 10, label: 'Veterano' },
  { value: 15, label: 'Expert' },
]

// Valores iniciais (NEX 5%) e ganho por nível de NEX seguinte.
export const CLASSES = {
  combatente: {
    label: 'Combatente',
    pv: [20, 4], pe: [2, 2], san: [12, 3], pd: [6, 3],
    trilhas: ['Aniquilador', 'Comandante de Campo', 'Guerreiro', 'Operações Especiais', 'Tropa de Choque'],
    skillsHint: 'Luta ou Pontaria, Fortitude ou Reflexos, mais 1 + Intelecto à escolha.',
    fixedSkills: [], freeSkills: (int) => 3 + int,
  },
  especialista: {
    label: 'Especialista',
    pv: [16, 3], pe: [3, 3], san: [16, 4], pd: [8, 4],
    trilhas: ['Atirador de Elite', 'Infiltrador', 'Médico de Campo', 'Negociador', 'Técnico'],
    skillsHint: '7 + Intelecto perícias à escolha.',
    fixedSkills: [], freeSkills: (int) => 7 + int,
  },
  ocultista: {
    label: 'Ocultista',
    pv: [12, 2], pe: [4, 4], san: [20, 5], pd: [10, 5],
    trilhas: ['Conduíte', 'Flagelador', 'Graduado', 'Intuitivo', 'Lâmina Paranormal'],
    skillsHint: 'Ocultismo e Vontade, mais 3 + Intelecto à escolha.',
    fixedSkills: ['ocultismo', 'vontade'], freeSkills: (int) => 3 + int,
  },
  personalizada: {
    label: 'Outra (valores manuais)',
    pv: [0, 0], pe: [0, 0], san: [0, 0], pd: [0, 0],
    trilhas: [],
    skillsHint: 'Defina os valores de PV, PE, SAN e PD na ficha.',
    fixedSkills: [], freeSkills: () => 0,
  },
}

// Origens: nome, perícias treinadas e nome do poder de origem.
export const ORIGINS = [
  ['Acadêmico', ['ciencias', 'investigacao'], 'Saber é Poder'],
  ['Agente de Saúde', ['intuicao', 'medicina'], 'Técnica Medicinal'],
  ['Amnésico', [], 'Vislumbres do Passado'],
  ['Artista', ['artes', 'enganacao'], 'Magnum Opus'],
  ['Atleta', ['acrobacia', 'atletismo'], '110%'],
  ['Chef', ['fortitude', 'profissao'], 'Ingrediente Secreto'],
  ['Criminoso', ['crime', 'furtividade'], 'O Crime Compensa'],
  ['Cultista Arrependido', ['ocultismo', 'religiao'], 'Traços do Outro Lado'],
  ['Desgarrado', ['fortitude', 'sobrevivencia'], 'Calejado'],
  ['Engenheiro', ['profissao', 'tecnologia'], 'Ferramentas Favoritas'],
  ['Executivo', ['diplomacia', 'profissao'], 'Processo Otimizado'],
  ['Investigador', ['investigacao', 'percepcao'], 'Faro para Pistas'],
  ['Lutador', ['luta', 'reflexos'], 'Mão Pesada'],
  ['Magnata', ['diplomacia', 'pilotagem'], 'Patrocinador da Ordem'],
  ['Mercenário', ['iniciativa', 'intimidacao'], 'Posição de Combate'],
  ['Militar', ['pontaria', 'tatica'], 'Para Bellum'],
  ['Operário', ['fortitude', 'profissao'], 'Ferramenta de Trabalho'],
  ['Policial', ['percepcao', 'pontaria'], 'Patrulha'],
  ['Religioso', ['religiao', 'vontade'], 'Acalentar'],
  ['Servidor Público', ['intuicao', 'vontade'], 'Espírito Cívico'],
  ['Teórico da Conspiração', ['investigacao', 'ocultismo'], 'Eu Já Sabia'],
  ['T.I.', ['investigacao', 'tecnologia'], 'Motor de Busca'],
  ['Trabalhador Rural', ['adestramento', 'sobrevivencia'], 'Desbravador'],
  ['Trambiqueiro', ['crime', 'enganacao'], 'Impostor'],
  ['Universitário', ['atualidades', 'investigacao'], 'Dedicação'],
  ['Vítima', ['reflexos', 'vontade'], 'Cicatrizes Psicológicas'],
].map(([name, skills, power]) => ({ name, skills, power }))

export const ELEMENTS = ['Sangue', 'Morte', 'Conhecimento', 'Energia', 'Medo']
export const ELEMENT_COLORS = {
  Sangue: '#d23b3b', Morte: '#9a9a9a', Conhecimento: '#e3b53c', Energia: '#a45be8', Medo: '#f2f2f2',
}

export const PATENTES = [
  { name: 'Recruta', pp: 0, limits: { I: 2, II: 0, III: 0, IV: 0 }, credit: 'Baixo' },
  { name: 'Operador', pp: 20, limits: { I: 3, II: 1, III: 0, IV: 0 }, credit: 'Médio' },
  { name: 'Agente Especial', pp: 50, limits: { I: 3, II: 2, III: 1, IV: 0 }, credit: 'Médio' },
  { name: 'Oficial de Operações', pp: 100, limits: { I: 3, II: 3, III: 2, IV: 1 }, credit: 'Alto' },
  { name: 'Agente de Elite', pp: 200, limits: { I: 3, II: 3, III: 3, IV: 2 }, credit: 'Ilimitado' },
]

export const CONDITIONS = [
  'Abalado', 'Agarrado', 'Alquebrado', 'Apavorado', 'Asfixiado', 'Atordoado', 'Caído', 'Cego', 'Confuso',
  'Debilitado', 'Desprevenido', 'Enjoado', 'Enlouquecendo', 'Enredado', 'Envenenado', 'Esmorecido', 'Exausto',
  'Fascinado', 'Fatigado', 'Fraco', 'Frustrado', 'Imóvel', 'Inconsciente', 'Indefeso', 'Lento', 'Machucado',
  'Morrendo', 'Ofuscado', 'Paralisado', 'Pasmo', 'Perturbado', 'Sangrando', 'Surdo', 'Surpreendido', 'Vulnerável',
]

export const DAMAGE_TYPES = [
  'Balístico', 'Corte', 'Impacto', 'Perfuração', 'Fogo', 'Frio', 'Eletricidade', 'Químico', 'Mental',
  'Sangue', 'Morte', 'Conhecimento', 'Energia', 'Medo',
]

export const ITEM_CATEGORIES = ['0', 'I', 'II', 'III', 'IV']
export const NEX_VALUES = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 99]

// Nível de NEX: 5% = 1, 10% = 2, ..., 95% = 19, 99% = 20.
export function nexLevel(nex) {
  const n = Number(nex) || 5
  return n >= 99 ? 20 : Math.max(1, Math.floor(n / 5))
}

export function patenteFor(pp) {
  return [...PATENTES].reverse().find((p) => (Number(pp) || 0) >= p.pp) || PATENTES[0]
}

// Poderes que mudam números da ficha sozinhos (os mesmos que o site antigo automatizava).
// Valem quando a habilidade na ficha está marcada como automática (campo `auto`).
// Os que dependem do NEX acompanham a subida de nível.
export const AUTOMATIONS = {
  'potencial-aprimorado': { name: 'Potencial Aprimorado', text: '+1 PE por NEX', pe: (l) => l },
  'sangue-de-ferro': { name: 'Sangue de Ferro', text: '+2 PV por NEX', pv: (l) => 2 * l },
  calejado: { name: 'Calejado', text: '+1 PV por NEX', pv: (l) => l },
  'casca-grossa': { name: 'Casca Grossa', text: '+1 PV por NEX', pv: (l) => l },
  'cicatrizes-psicologicas': { name: 'Cicatrizes Psicológicas', text: '+1 SAN por NEX', san: (l) => l },
  dedicacao: { name: 'Dedicação', text: '+1 PE e +1 por NEX ímpar; +1 PE por rodada', pe: (l) => Math.ceil(l / 2), peTurn: 1 },
  'mobilidade-acrobatica': { name: 'Mobilidade Acrobática', text: '+2 Defesa, +3m de deslocamento', defense: 2, movement: 3 },
  patrulha: { name: 'Patrulha', text: '+2 Defesa', defense: 2 },
  'reflexos-defensivos': { name: 'Reflexos Defensivos', text: '+2 Defesa e em testes de resistência', defense: 2, skills: { fortitude: 2, reflexos: 2, vontade: 2 } },
  gatuno: { name: 'Gatuno', text: '+5 em Atletismo e Crime', skills: { atletismo: 5, crime: 5 } },
  'rituais-eficientes': { name: 'Rituais Eficientes', text: '+5 na DT dos rituais', ritualDt: 5 },
}
const foldName = (n) => String(n || '').replace(/^\s*NEX\s*\d+%\s*-\s*/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const AUTO_BY_NAME = Object.fromEntries(Object.entries(AUTOMATIONS).map(([id, a]) => [foldName(a.name), id]))
export const automationFor = (name) => AUTO_BY_NAME[foldName(name)] || null
const activeAutomations = (sheet) => (sheet.abilities || [])
  .map((a) => (a?.auto ? AUTOMATIONS[typeof a.auto === 'string' ? a.auto : automationFor(a.name)] : null)).filter(Boolean)

export function skillBonus(sheet, key) {
  const s = sheet.skills?.[key] || {}
  const auto = activeAutomations(sheet).reduce((t, a) => t + (a.skills?.[key] || 0), 0)
  return (Number(s.training) || 0) + (Number(s.bonus) || 0) + auto
}

// Valores derivados da ficha.
export function computeStats(sheet) {
  const a = sheet.attributes || {}
  const vig = Number(a.vig) || 0, pre = Number(a.pre) || 0, agi = Number(a.agi) || 0, forc = Number(a.for) || 0
  const lvl = nexLevel(sheet.nex)
  const cls = CLASSES[sheet.className] || CLASSES.personalizada
  const st = sheet.stats || {}
  const custom = sheet.customClass || {}
  const base = (k, attr) => {
    const [ini, per] = sheet.className === 'personalizada'
      ? [Number(custom[k + 'Base']) || 0, Number(custom[k + 'Per']) || 0]
      : cls[k]
    const attrBonus = attr ?? 0
    return ini + attrBonus + (lvl - 1) * (per + attrBonus)
  }
  const autos = activeAutomations(sheet)
  const autoSum = (k) => autos.reduce((t, a) => t + (typeof a[k] === 'function' ? a[k](lvl) : Number(a[k]) || 0), 0)
  const bonus = (k) => (Number(st[k]?.bonus) || 0) + autoSum(k)
  const protection = (sheet.inventory || []).filter((i) => i.equipped).reduce((s, i) => s + (Number(i.defense) || 0), 0)
  const defense = 10 + agi + protection + bonus('defense')
  const load = (sheet.inventory || []).reduce((s, i) => s + (Number(i.space) || 0) * (Number(i.quantity) || 1), 0)
  const maxLoad = (forc === 0 ? 2 : 5 * forc) + bonus('load')
  return {
    level: lvl,
    pv: base('pv', vig) + bonus('pv'),
    pe: base('pe', pre) + bonus('pe'),
    san: base('san', 0) + bonus('san'),
    pd: base('pd', pre) + bonus('pd'),
    peTurn: lvl + bonus('peTurn'),
    defense,
    protection,
    dodge: defense + skillBonus(sheet, 'reflexos'),
    block: skillBonus(sheet, 'fortitude'),
    ritualDt: 10 + lvl + pre + bonus('ritualDt'),
    movement: 9 + bonus('movement'),
    load,
    maxLoad,
    overloaded: load > maxLoad,
  }
}

// Ficha nova vazia.
export function blankSheet(uid) {
  return {
    uid,
    campaignId: null,
    name: '',
    player: '',
    imageUrl: '',
    origin: '',
    className: 'combatente',
    customClass: {},
    trilha: '',
    affinity: '',
    nex: 5,
    prestige: 0,
    useDetermination: false,
    attributes: { agi: 1, for: 1, int: 1, pre: 1, vig: 1 },
    skills: Object.fromEntries(SKILLS.map((s) => [s.key, { training: 0, bonus: 0 }])),
    stats: {
      pv: { current: 0, bonus: 0 }, pe: { current: 0, bonus: 0 }, san: { current: 0, bonus: 0 },
      pd: { current: 0, bonus: 0 }, defense: { bonus: 0 }, movement: { bonus: 0 }, load: { bonus: 0 },
      peTurn: { bonus: 0 }, ritualDt: { bonus: 0 },
    },
    resistances: '',
    proficiencies: '',
    conditions: [],
    deathMarks: 0,
    madnessMarks: 0,
    attacks: [],
    abilities: [],
    rituals: [],
    inventory: [],
    description: { appearance: '', personality: '', history: '', goal: '', notes: '' },
    shareStream: true,
    gmCanEdit: true,
    diceColor: '#a45be8',
  }
}

// Ajusta PV/PE/SAN/PD atuais para o máximo (usado ao criar a ficha).
export function fillCurrentToMax(sheet) {
  const c = computeStats(sheet)
  for (const k of ['pv', 'pe', 'san', 'pd']) sheet.stats[k].current = c[k]
  return sheet
}

export const uid = () => crypto.randomUUID().slice(0, 8)

// Completa campos que faltam (fichas antigas ou importadas) com os valores padrão.
export function normalizeSheet(sheet) {
  const base = blankSheet(sheet.uid)
  const out = { ...base, ...sheet }
  for (const k of ['attributes', 'description', 'customClass']) out[k] = { ...base[k], ...(sheet[k] || {}) }
  out.stats = { ...base.stats }
  for (const [k, v] of Object.entries(sheet.stats || {})) out.stats[k] = { ...(base.stats[k] || {}), ...v }
  out.skills = { ...base.skills }
  for (const [k, v] of Object.entries(sheet.skills || {})) out.skills[k] = { ...(base.skills[k] || { training: 0, bonus: 0 }), ...v }
  for (const k of ['attacks', 'abilities', 'rituals', 'inventory', 'conditions']) if (!Array.isArray(out[k])) out[k] = []
  return out
}
