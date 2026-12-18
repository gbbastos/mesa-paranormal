import { describe, it, expect } from 'vitest'
import { roll, parse, testFormula, naturalD20 } from '../src/game/dice.js'
import { computeStats, blankSheet, nexLevel } from '../src/game/rules.js'
import { runQuery } from '../src/backend/local.js'

const seq = (...v) => { let i = 0; return () => v[i++ % v.length] }

describe('dados', () => {
  it('soma termos', () => {
    const r = roll('2d6+3', {}, seq(4, 5))
    expect(r.total).toBe(12)
  })
  it('kh e kl', () => {
    expect(roll('3d20kh1+5', {}, seq(3, 17, 9)).total).toBe(22)
    expect(roll('2d20kl1', {}, seq(14, 6)).total).toBe(6)
  })
  it('subtrai e multiplica', () => {
    expect(roll('1d8-2', {}, seq(5)).total).toBe(3)
    expect(roll('1d10*2', {}, seq(7)).total).toBe(14)
  })
  it('troca atributos', () => {
    expect(roll('1d6+FOR', { for: 3 }, seq(2)).total).toBe(5)
  })
  it('recusa lixo', () => {
    expect(() => parse('2x6')).toThrow()
    expect(() => parse('')).toThrow()
    expect(() => parse('1d20 5')).toThrow()
  })
  it('fórmula de teste', () => {
    expect(testFormula(3, 5)).toBe('3d20kh1+5')
    expect(testFormula(0, 0)).toBe('2d20kl1')
    expect(testFormula(2, -2)).toBe('2d20kh1-2')
    expect(naturalD20(roll('3d20kh1', {}, seq(1, 20, 4)))).toBe(20)
  })
})

describe('ficha', () => {
  it('nível de NEX', () => {
    expect(nexLevel(5)).toBe(1); expect(nexLevel(50)).toBe(10); expect(nexLevel(99)).toBe(20)
  })
  it('combatente NEX 5% VIG 2 PRE 1', () => {
    const s = blankSheet('u'); s.attributes = { agi: 2, for: 1, int: 1, pre: 1, vig: 2 }
    const c = computeStats(s)
    expect(c.pv).toBe(22); expect(c.pe).toBe(3); expect(c.san).toBe(12); expect(c.defense).toBe(12)
  })
  it('ocultista NEX 10%', () => {
    const s = blankSheet('u'); s.className = 'ocultista'; s.nex = 10
    s.attributes = { agi: 1, for: 0, int: 2, pre: 3, vig: 1 }
    const c = computeStats(s)
    expect(c.pv).toBe(12 + 1 + 2 + 1); expect(c.pe).toBe(4 + 3 + 4 + 3); expect(c.san).toBe(25)
    expect(c.maxLoad).toBe(2); expect(c.ritualDt).toBe(10 + 2 + 3)
  })
})

describe('consulta local', () => {
  const all = {
    'a/1': { u: 'x', n: 2, tags: ['k'] }, 'a/2': { u: 'y', n: 1 }, 'a/3': { u: 'x', n: 3 },
    'a/1/sub/9': { u: 'x' },
  }
  it('filtra, ordena e limita sem pegar subcoleções', () => {
    expect(runQuery(all, 'a', { where: [['u', '==', 'x']], orderBy: ['n', 'desc'], limit: 1 }).map((r) => r.id)).toEqual(['3'])
    expect(runQuery(all, 'a', { where: [['tags', 'array-contains', 'k']] }).map((r) => r.id)).toEqual(['1'])
    expect(runQuery(all, 'a/1/sub').map((r) => r.id)).toEqual(['9'])
  })
})

import { createLocalBackend } from '../src/backend/local.js'
describe('backend local', () => {
  it('arrayUnion, arrayRemove, deleteField e caminhos com ponto', async () => {
    const store = {}
    globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v), removeItem: (k) => delete store[k] }
    const b = createLocalBackend()
    const id = await b.create('c', { members: ['a'], names: { a: 'A' }, x: { y: 1 } })
    await b.update(`c/${id}`, { members: b.arrayUnion('b', 'a'), 'names.b': 'B', 'x.y': b.deleteField() })
    let d = await b.get(`c/${id}`)
    expect(d.members).toEqual(['a', 'b']); expect(d.names).toEqual({ a: 'A', b: 'B' }); expect(d.x).toEqual({})
    await b.update(`c/${id}`, { members: b.arrayRemove('a') })
    d = await b.get(`c/${id}`)
    expect(d.members).toEqual(['b'])
  })
})

import { multiplyDice } from '../src/game/dice.js'
describe('crítico', () => {
  it('multiplica só os dados', () => {
    expect(multiplyDice('1d8+2d6+3', 2)).toBe('2d8+4d6+3')
    expect(multiplyDice('d12+FOR', 3)).toBe('3d12+FOR')
  })
})

import { diffPatch } from '../src/composables/useSheet.js'
describe('gravação parcial', () => {
  it('gera caminhos com ponto só para o que mudou', () => {
    const a = { name: 'A', stats: { pv: { current: 5 }, pe: { current: 2 } }, abilities: [1] }
    const b = { name: 'A', stats: { pv: { current: 3 }, pe: { current: 2 } }, abilities: [1, 2] }
    expect(diffPatch(a, b)).toEqual({ 'stats.pv': { current: 3 }, abilities: [1, 2] })
  })
})

describe('poderes automáticos', () => {
  it('Calejado e Potencial Aprimorado acompanham o NEX; desligado não conta', async () => {
    const { blankSheet, computeStats } = await import('../src/game/rules.js')
    const s = blankSheet('u'); s.nex = 30
    const base = computeStats(s)
    s.abilities = [{ name: 'Calejado', auto: true }, { name: 'Potencial Aprimorado', auto: true }, { name: 'NEX 65% - Rituais Eficientes', auto: false }]
    let c = computeStats(s)
    expect(c.pv - base.pv).toBe(6)
    expect(c.pe - base.pe).toBe(6)
    expect(c.ritualDt).toBe(base.ritualDt)
    s.nex = 35
    c = computeStats(s)
    expect(c.pv - computeStats({ ...s, abilities: [] }).pv).toBe(7)
  })
  it('Gatuno soma em Atletismo e Crime; Mobilidade Acrobática na Defesa e deslocamento', async () => {
    const { blankSheet, computeStats, skillBonus } = await import('../src/game/rules.js')
    const s = blankSheet('u')
    s.abilities = [{ name: 'NEX 40% - Gatuno', auto: true }, { name: 'Mobilidade Acrobática', auto: true }]
    expect(skillBonus(s, 'atletismo')).toBe(5)
    expect(skillBonus(s, 'crime')).toBe(5)
    expect(skillBonus(s, 'luta')).toBe(0)
    const c = computeStats(s)
    expect(c.defense).toBe(10 + 1 + 2)
    expect(c.movement).toBe(12)
  })
  it('import do site antigo marca o automático e mantém o máximo de antes', async () => {
    const { convertCharacter } = await import('../src/lib/importCris.js')
    const { computeStats } = await import('../src/game/rules.js')
    const s = convertCharacter({ name: 'X', statsClass: 'Combatente', nex: '30%', attributes: { dex: 1, str: 1, int: 1, pre: 1, con: 2 }, maxPv: 70,
      powers: [{ name: 'Calejado', hasAutomation: true, isAutomationOn: true, automationId: 'calejado' }] }, 'u')
    expect(s.abilities[0].auto).toBe(true)
    expect(computeStats(s).pv).toBe(70)
  })
})
