// Baixa do site antigo (C.R.I.S.) o conteúdo oficial do livro e converte para o formato deste app.
// Só entra o que o Cris marcava como fonte "Ordem Paranormal". Conteúdo de parceiros
// (Toca dos Monstros, Culto da Criação, Marcas Fragmentadas, Arquivos Confidenciais,
// armas de criadores) fica de fora.
import { avaliarModulo } from './avaliar.mjs'
import { convertCreature, stripHtml } from '../../src/lib/importCris.js'

export const SITE = 'https://crisordemparanormal.com'
const FONTE = 'Ordem Paranormal RPG'
const CHUNKS = ['CharacterSheet', 'creatures', 'attributes', 'ClassCard', 'characterAutomations']

async function baixar(url, tentativas = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compendio-mesa)' } })
      if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`)
      return await r.text()
    } catch (e) {
      if (i >= tentativas) throw e
      await new Promise((ok) => setTimeout(ok, 1000 * 2 ** i))
    }
  }
}

// Devolve { nomeDoChunk: { valores, exports } } com os arquivos de dados do site.
export async function baixarDados(log = () => {}) {
  const html = await baixar(`${SITE}/`)
  const main = html.match(/\/assets\/index-[\w-]+\.js/)?.[0]
  if (!main) throw new Error('Não achei o código principal do site antigo. Ele pode ter saído do ar.')
  const js = await baixar(SITE + main)
  const nomes = [...new Set(js.match(/assets\/[\w.-]+\.js/g) || [])]
  const out = {}
  for (const base of CHUNKS) {
    const arq = nomes.find((n) => n.startsWith(`assets/${base}-`))
    if (!arq) throw new Error(`Não achei o arquivo "${base}" no site antigo.`)
    log(`  lendo ${arq}`)
    out[base] = avaliarModulo(await baixar(`${SITE}/${arq}`))
  }
  return out
}

const listas = (mod) => Object.values(mod.valores).filter((v) => Array.isArray(v) && v.length && v.every((x) => x && typeof x === 'object' && !Array.isArray(x)))
const temFonte = (lista) => lista.some((x) => x.source)
const maior = (ls) => ls.sort((a, b) => b.length - a.length)[0] || []
const texto = (h) => stripHtml(h)
const num = (v, d = 0) => { const x = parseFloat(v); return Number.isFinite(x) ? x : d }
const CUSTO_CIRCULO = { 1: 1, 2: 3, 3: 6, 4: 10 }

function prereq(desc) {
  const m = texto(desc).match(/Pré-requisitos?:\s*([^\n]+?)(?:\.\s*$|\.\s|\n|$)/i)
  return m ? m[1].trim() : ''
}

function habilidade(p, origem) {
  return { type: 'ability', name: p.name, source: FONTE, data: { source: origem, cost: 0, prerequisites: prereq(p.description), description: texto(p.description) } }
}

function ritual(r) {
  const circulo = num(r.circle, 1)
  return {
    type: 'ritual', name: r.name, source: FONTE,
    data: {
      element: r.element || 'Varia', circle: circulo, cost: CUSTO_CIRCULO[circulo] ?? 1,
      execution: r.execution || '', range: r.range || '', target: r.target || r.area || '', duration: r.duration || '',
      resistance: r.save || r.resistance || '', damage: r.normalDice || '',
      discente: r.discenteDice || '', verdadeiro: r.verdadeiroDice || '',
      description: texto(r.description),
    },
  }
}

function arma(a) {
  const dano = [a.damage, a.secondaryDamage].filter(Boolean).join(' / ')
  const linha = [a.proficiencie, a.type, a.handling, `dano ${dano}${a.damageType ? ` ${a.damageType.toLowerCase()}` : ''}`,
    `crítico ${a.criticalRange ?? 20}/x${a.criticalMult ?? 2}`, a.range && a.range !== '-' ? `alcance ${a.range.toLowerCase()}` : '']
    .filter(Boolean).join(' · ')
  return {
    type: 'item', name: a.name, source: FONTE,
    data: {
      kind: 'Arma', category: String(a.category ?? '0'), space: num(a.slots, 1), defense: 0,
      damage: a.damage || '', damageType: a.damageType || '', critRange: num(a.criticalRange, 20), critMult: num(a.criticalMult, 2),
      range: a.range && a.range !== '-' ? a.range : '', description: [linha, texto(a.description)].filter(Boolean).join('\n\n'),
    },
  }
}

function item(i, tipo) {
  const extra = i.element ? `Item amaldiçoado de ${i.element}.` : ''
  return {
    type: 'item', name: i.name, source: FONTE,
    data: {
      kind: tipo, element: i.element || '', category: String(i.category ?? '0'), space: num(i.slots, 1), defense: num(i.defense),
      description: [extra, texto(i.description)].filter(Boolean).join('\n\n'),
    },
  }
}

// Converte os dados lidos do site no compêndio { tipo: [entradas] }.
export function montarCompendio(dados) {
  const ficha = listas(dados.CharacterSheet)
  const de = (cond) => ficha.filter((l) => l.every(cond) && !temFonte(l))

  const rituais = maior(de((x) => x.circle != null && x.execution != null))
  const poderesParanormais = maior(de((x) => x.element && x.description && x.circle == null && !x.itemType))
  const amaldicoados = maior(de((x) => x.itemType === 'cursedItem'))
  const armas = maior(de((x) => x.itemType === 'weapon'))
  const municoes = maior(de((x) => x.itemType === 'ammunition'))
  const protecoes = maior(de((x) => x.itemType === 'protection'))
  const gerais = maior(de((x) => x.itemType === 'misc'))

  const criaturas = maior(listas(dados.creatures).filter((l) => l.every((x) => x.vd != null && x.name) && !temFonte(l)))
  const classes = maior(listas(dados.attributes).filter((l) => l.every((x) => x.initialPv != null)))
  const origens = maior(listas(dados.ClassCard).filter((l) => l.every((x) => Array.isArray(x.skills) && x.power)))
  const pericias = maior(listas(dados.characterAutomations).filter((l) => l.every((x) => x.attribute && x.trainingDegree != null)))

  const minimo = { rituais: [rituais, 60], criaturas: [criaturas, 40], classes: [classes, 3], origens: [origens, 20], armas: [armas, 20], pericias: [pericias, 25], poderesParanormais: [poderesParanormais, 10], amaldicoados: [amaldicoados, 10], gerais: [gerais, 15] }
  for (const [nome, [lista, min]] of Object.entries(minimo)) {
    if (lista.length < min) throw new Error(`Achei só ${lista.length} ${nome} no site antigo (esperava pelo menos ${min}). O site pode ter mudado.`)
  }

  const abilities = []
  for (const c of classes) {
    for (const a of c.abilities || []) abilities.push(habilidade(a, `Habilidade de ${c.name}`))
    for (const p of c.powers || []) abilities.push(habilidade(p, `Poder de ${c.name}`))
    for (const t of c.paths || []) for (const a of t.abilities || []) abilities.push(habilidade(a, `Trilha ${t.name} (${c.name})`))
  }
  for (const o of origens) if (o.power) abilities.push(habilidade(o.power, `Origem ${o.name}`))
  for (const p of poderesParanormais) abilities.push(habilidade(p, `Poder paranormal (${p.element})`))

  return {
    ritual: rituais.map(ritual),
    creature: criaturas.map((c) => {
      const conv = convertCreature(c)
      conv.data.imageUrl = ''
      return { type: 'creature', name: conv.name, source: FONTE, data: conv.data }
    }),
    ability: abilities,
    item: [
      ...armas.map(arma),
      ...municoes.map((i) => item(i, 'Munição')),
      ...protecoes.map((i) => item(i, 'Proteção')),
      ...gerais.map((i) => item(i, i.tag || 'Item geral')),
      ...amaldicoados.map((i) => item(i, 'Item amaldiçoado')),
    ],
    origin: origens.map((o) => ({
      type: 'origin', name: o.name, source: FONTE,
      data: { skills: o.skills, power: { name: o.power.name, description: texto(o.power.description) }, description: texto(o.description) },
    })),
    class: classes.map((c) => ({
      type: 'class', name: c.name, source: FONTE,
      data: {
        summary: texto(c.shortDescription), description: texto(c.description), proficiencies: texto(c.proficiencies),
        pv: `${c.initialPv} + VIG (+${c.levelPv} + VIG por NEX)`, pe: `${c.initialPe} + PRE (+${c.levelPe} + PRE por NEX)`,
        san: `${c.initialSan} (+${c.levelSan} por NEX)`, pd: c.initialPd != null ? `${c.initialPd} + PRE (+${c.levelPd} + PRE por NEX)` : '',
        trainedSkills: [
          ...(c.trainedSkills?.skills || []),
          ...(c.trainedSkills?.optionSkils || []).map((op) => op.join(' ou ')),
        ].join('; ') + (c.trainedSkills?.quantity ? ` e mais ${c.trainedSkills.quantity} à sua escolha (+ INT)` : ''),
        table: (c.table || []).map((t, i) => `NEX ${i === 19 ? 99 : (i + 1) * 5}%: ${texto(t)}`),
        paths: (c.paths || []).map((t) => ({ name: t.name, description: texto(t.description) })),
      },
    })),
    skill: pericias.map((p) => ({
      type: 'skill', name: p.name, source: FONTE,
      data: { attribute: p.attribute, onlyTrained: !!p.onlyTrained, loadPenalty: !!p.loadPenalty, description: texto(p.description) },
    })),
  }
}

// Agrupa em partes que cabem num documento do Firestore (limite de 1 MiB).
export function dividirEmPartes(compendio, limite = 700_000) {
  const partes = []
  for (const [tipo, itens] of Object.entries(compendio)) {
    let atual = []
    let tamanho = 2
    let n = 1
    for (const it of itens) {
      const t = Buffer.byteLength(JSON.stringify(it)) + 1
      if (atual.length && tamanho + t > limite) { partes.push({ id: `${tipo}-${n++}`, type: tipo, items: atual }); atual = []; tamanho = 2 }
      atual.push(it); tamanho += t
    }
    if (atual.length) partes.push({ id: `${tipo}-${n}`, type: tipo, items: atual })
  }
  return partes
}
