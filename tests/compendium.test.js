import { describe, it, expect } from 'vitest'
import { avaliarModulo } from '../scripts/compendio/avaliar.mjs'
import { dividirEmPartes } from '../scripts/compendio/extrair.mjs'
import { parseCompendiumDocs } from '../src/composables/useCompendium.js'
import { toSheetEntry, weaponAttack, isWeapon } from '../src/lib/compendium.js'

describe('leitura dos dados do site antigo', () => {
  it('monta listas literais sem executar o código', () => {
    const js = 'import{x as q}from"./a.js";const a=[{name:"Faca",n:1,ok:!0}],b=[...a,{name:"Arco",ammo:a[0].name,t:`x`}];function f(){const a=[];globalThis.hack=1}const c=q();export{b as B};'
    const { valores, exports } = avaliarModulo(js)
    expect(valores.a).toEqual([{ name: 'Faca', n: 1, ok: true }])
    expect(valores.b[1]).toEqual({ name: 'Arco', ammo: 'Faca', t: 'x' })
    expect('c' in valores).toBe(false)
    expect(exports).toEqual({ B: 'b' })
    expect(globalThis.hack).toBeUndefined()
  })
  it('divide em partes que cabem no Firestore e lê de volta com ids estáveis', () => {
    const comp = { ritual: Array.from({ length: 30 }, (_, i) => ({ type: 'ritual', name: `Ritual ${i % 29}`, data: { t: 'x'.repeat(100) } })) }
    const partes = dividirEmPartes(comp, 1000)
    expect(partes.length).toBeGreaterThan(1)
    const docs = partes.map((p) => ({ id: p.id, type: p.type, json: JSON.stringify(p.items) }))
    const lidos = parseCompendiumDocs(docs.reverse())
    expect(lidos).toHaveLength(30)
    expect(new Set(lidos.map((i) => i.id)).size).toBe(30)
    expect(lidos[0]).toMatchObject({ id: 'cp-ritual-ritual-0', compendium: true })
    expect(lidos.find((i) => i.id === 'cp-ritual-ritual-0-2')).toBeTruthy()
  })
})

describe('compêndio na ficha', () => {
  it('converte ritual, item e poder; arma vira ataque', () => {
    const r = toSheetEntry({ type: 'ritual', name: 'R', data: { element: 'Morte', circle: 1, cost: 1, damage: '3d8+3' } })
    expect(r).toMatchObject({ name: 'R', element: 'Morte', circle: 1, damage: '3d8+3' })
    const faca = { type: 'item', name: 'Faca', data: { category: '0', space: 1, damage: '1d4', damageType: 'Corte', critRange: 19, critMult: 2, range: 'Curto' } }
    expect(isWeapon(faca)).toBe(true)
    expect(toSheetEntry(faca)).toMatchObject({ name: 'Faca', quantity: 1, category: '0' })
    expect(weaponAttack(faca)).toMatchObject({ name: 'Faca', skill: 'pontaria', damage: '1d4', critRange: 19 })
    const p = toSheetEntry({ type: 'ability', name: 'P', compendium: true, data: { source: 'Poder de Combatente', prerequisites: 'For 2', description: 'Faz algo.' } })
    expect(p).toMatchObject({ source: 'Poder de Combatente', description: 'Pré-requisito: For 2\nFaz algo.' })
  })
})
