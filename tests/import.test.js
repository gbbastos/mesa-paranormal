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

describe('campanhas: log, cenas, combates', async () => {
  const { convertLog, convertScenes, convertCombats, investigationNotes, absUrl } = await import('../src/lib/importCris.js')

  it('converte o log e pula as rolagens secretas', () => {
    const log = convertLog({ campaignLogMessages: [
      { sender: 'Ana', timestamp: 1700000000000, contentType: 'roll', content: { title: 'Ocultismo', total: 17, output: '<b>[12]</b>+5', notation: '1d20+5' } },
      { sender: 'Mestre', timestamp: 1700000001000, contentType: 'roll', isPrivate: true, content: { title: 'Segredo', total: 3 } },
      { sender: 'Bruno', timestamp: 1700000002000, contentType: 'attackRoll', content: { title: 'Machete', totalAttack: 21, totalDamage: 9, critical: true, attackTooltip: '<i>21</i>' } },
      { sender: 'Ana', timestamp: 1700000003000, content: 'Vou abrir a porta' },
    ] })
    expect(log).toHaveLength(3)
    expect(log[0]).toMatchObject({ kind: 'roll', author: 'Ana', label: 'Ocultismo', total: 17, formula: '1d20+5', text: '[12]+5' })
    expect(log[0].createdAt.getTime()).toBe(1700000000000)
    expect(log[1]).toMatchObject({ kind: 'roll', label: 'Ataque: Machete', total: 21, crit: true, text: '21', damage: { total: 9 } })
    expect(log[2]).toMatchObject({ kind: 'text', text: 'Vou abrir a porta' })
    expect(convertLog(null)).toEqual([])
    const many = { campaignLogMessages: Array.from({ length: 250 }, (_, i) => ({ sender: 'x', content: `m${i}` })) }
    expect(convertLog(many).at(-1).text).toBe('m249')
    expect(convertLog(many)).toHaveLength(200)
  })

  it('converte as cenas, ajustando os tokens à grade sem sobrepor', () => {
    const { scenes, activeKey } = convertScenes({
      currentCena: 'a', currentPlayersCena: 'b',
      cenas: [
        { id: 'a', name: 'Rua', imgURL: '/img/rua.png', tokens: [
          { name: 'A', imgURL: 'https://x/a.png', styles: { x: 0, y: 0 } },
          { name: 'B', styles: { x: 10, y: 5 } },
          { name: 'C', styles: { x: 1900, y: 1300 } },
        ] },
        { id: 'b', name: 'Casa', tokens: [] },
      ],
    })
    expect(activeKey).toBe('b')
    expect(scenes).toHaveLength(2)
    expect(scenes[0]).toMatchObject({ key: 'a', name: 'Rua', backgroundUrl: 'https://crisordemparanormal.com/img/rua.png', cols: 20, rows: 14, order: 0 })
    const pos = scenes[0].tokens.map((t) => `${t.x},${t.y}`)
    expect(new Set(pos).size).toBe(3)
    expect(scenes[0].tokens[0]).toMatchObject({ x: 0, y: 0, imageUrl: 'https://x/a.png' })
    for (const t of scenes[0].tokens) { expect(t.x).toBeLessThan(20); expect(t.y).toBeLessThan(14) }
    expect(convertScenes(undefined)).toEqual({ scenes: [], activeKey: null })
  })

  it('converte combates e fichas de investigação', () => {
    const cbs = convertCombats([{ name: 'Emboscada', creatures: [{ name: 'Zumbi', initiativeValue: 12 }, { name: 'Zumbi 2' }] }, {}])
    expect(cbs[0].name).toBe('Emboscada')
    expect(cbs[0].creatures.map((c) => c.initiative)).toEqual([12, null])
    expect(cbs[1]).toEqual({ name: 'Combate 2', creatures: [] })
    const notes = investigationNotes({ investigationSheets: [{ name: 'Caso 1', summary: '<p>Sumiço</p>', clues: 'Pegadas' }] })
    expect(notes).toBe('## Caso 1\nResumo: Sumiço\nPistas: Pegadas')
    expect(absUrl('')).toBe('')
    expect(absUrl('https://a/b')).toBe('https://a/b')
  })
})
