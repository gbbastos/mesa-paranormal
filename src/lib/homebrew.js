import { ELEMENTS, ITEM_CATEGORIES, DAMAGE_TYPES } from '../game/rules.js'

export const HB_TYPES = {
  ritual: { label: 'Rituais', one: 'Ritual', novo: 'Novo ritual' },
  item: { label: 'Itens', one: 'Item', novo: 'Novo item' },
  ability: { label: 'Habilidades e poderes', one: 'Habilidade', novo: 'Nova habilidade' },
  creature: { label: 'Ameaças', one: 'Ameaça', novo: 'Nova ameaça' },
}

export const HB_FIELDS = {
  ritual: [
    { key: 'element', label: 'Elemento', type: 'select', options: ELEMENTS },
    { key: 'circle', label: 'Círculo', type: 'number' }, { key: 'cost', label: 'Custo (PE)', type: 'number' },
    { key: 'execution', label: 'Execução' }, { key: 'range', label: 'Alcance' }, { key: 'target', label: 'Alvo/Área' },
    { key: 'duration', label: 'Duração' }, { key: 'resistance', label: 'Resistência' },
    { key: 'damage', label: 'Dano/efeito rolável' }, { key: 'description', label: 'Descrição', type: 'textarea' },
  ],
  item: [
    { key: 'category', label: 'Categoria', type: 'select', options: ITEM_CATEGORIES },
    { key: 'space', label: 'Espaços', type: 'number' }, { key: 'defense', label: 'Defesa (proteção)', type: 'number' },
    { key: 'damage', label: 'Dano (se for arma)' }, { key: 'damageType', label: 'Tipo de dano', type: 'select', options: ['', ...DAMAGE_TYPES] },
    { key: 'description', label: 'Descrição', type: 'textarea' },
  ],
  ability: [
    { key: 'source', label: 'Tipo/origem (classe, trilha, paranormal…)' }, { key: 'cost', label: 'Custo (PE)', type: 'number' },
    { key: 'prerequisites', label: 'Pré-requisitos' }, { key: 'description', label: 'Descrição', type: 'textarea' },
  ],
  creature: [
    { key: 'element', label: 'Elemento', type: 'select', options: ['', ...ELEMENTS] },
    { key: 'vd', label: 'VD', type: 'number' }, { key: 'kind', label: 'Tipo (criatura, pessoa, animal…)' },
    { key: 'size', label: 'Tamanho' }, { key: 'pv', label: 'PV', type: 'number' }, { key: 'defense', label: 'Defesa', type: 'number' },
    { key: 'initiative', label: 'Bônus de iniciativa', type: 'number' }, { key: 'perception', label: 'Percepção', type: 'number' },
    { key: 'movement', label: 'Deslocamento' }, { key: 'presence', label: 'Presença perturbadora (DT, dano, NEX imune)', wide: true },
    { key: 'resistances', label: 'Resistências', wide: true }, { key: 'vulnerabilities', label: 'Vulnerabilidades' },
    { key: 'immunities', label: 'Imunidades' }, { key: 'skills', label: 'Perícias', wide: true },
    { key: 'abilities', label: 'Habilidades', type: 'textarea' }, { key: 'description', label: 'Descrição', type: 'textarea' },
  ],
}

export function blankData(type) {
  return {
    ritual: { element: 'Conhecimento', circle: 1, cost: 1, description: '' },
    item: { category: '0', space: 1, defense: 0, description: '' },
    ability: { source: '', cost: 0, description: '' },
    creature: { element: '', vd: 20, pv: 20, defense: 12, initiative: 0, attributes: { agi: 1, for: 1, int: 1, pre: 1, vig: 1 }, actions: [], imageUrl: '' },
  }[type]
}
