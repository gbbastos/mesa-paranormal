import { describe, it, expect } from 'vitest'
import { convertCharacter, convertCreature, stripHtml, parseBackup } from '../src/lib/importCris.js'
import { computeStats } from '../src/game/rules.js'

const old = {
  _id: 'x', name: 'Dante', player: 'Gab', attributes: { str: 1, dex: 3, int: 1, con: 2, pre: 2 },
  backgroundName: 'Policial', className: 'Combatente', statsClass: 'Combatente', nex: '10%',
  maxPv: 30, currentPv: 21, maxPe: 6, currentPe: 4, maxSan: 15, currentSan: 15, maxPd: 0, currentPd: 0,
  bonusDefense: 1, protectionDefense: 2, movement: 9,
  skills: [{ name: 'Luta', trainingDegree: '5', otherBonus: 2 }, { name: 'Percepção', trainingDegree: '10', otherBonus: 0 }],
  attacks: [{ name: 'Faca', range: 'Corpo a corpo', criticalMult: 2, criticalRange: 19, damage: [{ value: '1d4', damageType: 'corte' }] }],
  powers: [{ name: 'Patrulha', description: '<p>Você <b>recebe</b> +2.</p>' }],
  rituals: [{ name: 'Decadência', circle: '1', element: 'Morte', execution: 'Padrão', save: 'Fortitude reduz' }],
  inventory: [{ name: 'Colete', category: 'I', slots: 2 }],
  description: { physical: 'Alto', anotation: 'nota' }, deathMarks: [true, false, false], private: false,
}

describe('importar ficha', () => {
  it('converte e mantém os máximos antigos', () => {
    const s = convertCharacter(old, 'me')
    expect(s.uid).toBe('me'); expect(s.className).toBe('combatente'); expect(s.nex).toBe(10)
    expect(s.attributes).toEqual({ agi: 3, for: 1, int: 1, pre: 2, vig: 2 })
    expect(s.skills.luta).toEqual({ training: 5, bonus: 2 }); expect(s.skills.percepcao.training).toBe(10)
    const c = computeStats(s)
    expect(c.pv).toBe(30); expect(c.pe).toBe(6); expect(c.san).toBe(15)
    expect(s.stats.pv.current).toBe(21)
    expect(c.defense).toBe(10 + 3 + 3)
    expect(s.attacks[0]).toMatchObject({ name: 'Faca', damage: '1d4', damageType: 'Corte', critRange: 19, skill: 'luta' })
    expect(s.abilities[0].description).toBe('Você recebe +2.')
    expect(s.rituals[0]).toMatchObject({ circle: 1, element: 'Morte', resistance: 'Fortitude reduz', cost: 1 })
    expect(s.inventory[0]).toMatchObject({ category: 'I', space: 2 })
    expect(s.description.notes).toBe('nota'); expect(s.deathMarks).toBe(1)
  })
  it('converte criatura', () => {
    const c = convertCreature({ name: 'Barata', vd: 5, defense: 18, pvMax: 10, attributes: { dex: 1, str: 0, int: 0, pre: 2, con: 2 },
      skills: { initiative: { rollNumber: 1, rollBonus: 0 }, perception: { rollNumber: 2, rollBonus: 2 } },
      actions: [{ name: 'Agredir', attacks: [{ name: 'MORDIDA', rollNumber: 1, rollBonus: 0, damage: [{ value: '1d3' }] }] }],
      powers: [{ name: 'Não morre', description: '<p>x</p>' }] })
    expect(c.data).toMatchObject({ vd: 5, pv: 10, defense: 18, perception: 2 })
    expect(c.data.actions[0]).toMatchObject({ name: 'Agredir: MORDIDA', test: '1d20kh1+0', damage: '1d3' })
    expect(c.data.attributes.vig).toBe(2)
  })
  it('limpa html', () => { expect(stripHtml('<p>a</p><p>b &amp; c</p>')).toBe('a\nb & c') })
  it('separa fichas de outros jogadores', () => {
    const b = parseBackup({ characters: [old], campaigns: [{ _id: 'c', _characters: [old, { _id: 'y', name: 'Outro' }] }] })
    expect(b.characters.length).toBe(1); expect(b.otherCharacters.map((c) => c._id)).toEqual(['y'])
    expect(() => parseBackup({ foo: 1 })).toThrow()
  })
})
