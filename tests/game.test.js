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
