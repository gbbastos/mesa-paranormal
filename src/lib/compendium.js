// Converte uma entrada do compêndio (ou de homebrew) no formato das listas da ficha.
import { uid, automationFor } from '../game/rules.js'

export const SHEET_TARGET = { ritual: 'rituals', item: 'inventory', ability: 'abilities' }

export function toSheetEntry(h) {
  const d = h.data || {}
  if (h.type === 'ritual') {
    return {
      id: uid(), name: h.name, element: d.element || 'Conhecimento', circle: Number(d.circle) || 1, cost: Number(d.cost) || 0,
      execution: d.execution || '', range: d.range || '', target: d.target || '', duration: d.duration || '',
      resistance: d.resistance || '', damage: d.damage || '', description: d.description || '',
    }
  }
  if (h.type === 'item') {
    return {
      id: uid(), name: h.name, category: String(d.category ?? '0'), space: Number(d.space) || 0, quantity: 1,
      defense: Number(d.defense) || 0, equipped: false, description: d.description || '',
    }
  }
  return {
    id: uid(), name: h.name, source: d.source || (h.compendium ? 'Livro' : 'Homebrew'), cost: Number(d.cost) || 0,
    auto: !!automationFor(h.name),
    description: [d.prerequisites && !String(d.description || '').includes(d.prerequisites) ? `Pré-requisito: ${d.prerequisites}` : '', d.description || ''].filter(Boolean).join('\n'),
  }
}

// Arma do compêndio vira também um ataque pronto na ficha.
export function weaponAttack(h) {
  const d = h.data || {}
  const ranged = !!d.range && !/corpo|adjacente/i.test(d.range)
  return {
    id: uid(), name: h.name, skill: ranged ? 'pontaria' : 'luta', bonus: 0, damage: d.damage || '',
    damageType: d.damageType || '', critRange: Number(d.critRange) || 20, critMult: Number(d.critMult) || 2,
    range: d.range || '', ammo: '', notes: '',
  }
}

export const isWeapon = (h) => h.type === 'item' && !!h.data?.damage
