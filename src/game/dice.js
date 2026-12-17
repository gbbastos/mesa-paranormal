// Rolagem de dados. Aceita expressões como:
//   1d20+5   3d20kh1+10   2d20kl1   2d6+1d8+3   4d6-1   d20   2d10*2 (multiplica o total)
// Siglas de atributo (AGI, FOR, INT, PRE, VIG) são trocadas pelos valores informados.

export function randomInt(max) {
  // Inteiro uniforme em [1, max] usando crypto, sem viés de módulo.
  const buf = new Uint32Array(1)
  const limit = Math.floor(0x100000000 / max) * max
  let x
  do { crypto.getRandomValues(buf); x = buf[0] } while (x >= limit)
  return (x % max) + 1
}

const TERM = /([+-]?)\s*(?:(\d*)d(\d+)(?:(kh|kl)(\d+))?|(\d+))/giy

export function substituteAttributes(expr, attrs = {}) {
  return expr.replace(/\b(AGI|FOR|INT|PRE|VIG)\b/gi, (m) => String(Number(attrs[m.toLowerCase()]) || 0))
}

export function parse(expr) {
  let src = String(expr || '').trim().replace(/\s*([+\-*])\s*/g, '$1').toLowerCase()
  if (!src) throw new Error('Expressão vazia')
  if (/\s/.test(src)) throw new Error(`Falta + ou - em "${expr}"`)
  let multiplier = 1
  const mul = src.match(/^(.*)\*(\d+)$/)
  if (mul) { src = mul[1]; multiplier = Number(mul[2]) }
  const terms = []
  TERM.lastIndex = 0
  let pos = 0
  while (pos < src.length) {
    TERM.lastIndex = pos
    const m = TERM.exec(src)
    if (!m || m.index !== pos) throw new Error(`Não entendi "${expr}" perto de "${src.slice(pos)}"`)
    if (pos > 0 && !m[1]) throw new Error(`Falta + ou - em "${expr}"`)
    const sign = m[1] === '-' ? -1 : 1
    if (m[6] !== undefined) terms.push({ type: 'num', sign, value: Number(m[6]) })
    else {
      const count = m[2] === '' ? 1 : Number(m[2])
      const sides = Number(m[3])
      if (count < 1 || count > 100) throw new Error('Quantidade de dados deve ser de 1 a 100')
      if (sides < 2 || sides > 1000) throw new Error('Dado deve ter de 2 a 1000 lados')
      const keep = m[4] ? { mode: m[4], n: Math.min(Number(m[5]) || 1, count) } : null
      terms.push({ type: 'dice', sign, count, sides, keep })
    }
    pos = TERM.lastIndex
  }
  return { terms, multiplier }
}

export function roll(expr, attrs, rng = randomInt) {
  const formula = substituteAttributes(String(expr), attrs)
  const { terms, multiplier } = parse(formula)
  let total = 0
  const parts = terms.map((t) => {
    if (t.type === 'num') { total += t.sign * t.value; return { ...t } }
    const rolls = Array.from({ length: t.count }, () => rng(t.sides))
    let keptIdx = rolls.map((_, i) => i)
    if (t.keep) {
      const order = keptIdx.slice().sort((a, b) => (t.keep.mode === 'kh' ? rolls[b] - rolls[a] : rolls[a] - rolls[b]))
      keptIdx = order.slice(0, t.keep.n)
    }
    const sum = keptIdx.reduce((s, i) => s + rolls[i], 0)
    total += t.sign * sum
    return { ...t, rolls, kept: keptIdx }
  })
  total *= multiplier
  return { formula, total, parts, multiplier, text: describe(parts, multiplier) }
}

export function describe(parts, multiplier = 1) {
  const s = parts.map((p, i) => {
    const sign = p.sign < 0 ? '-' : i > 0 ? '+' : ''
    if (p.type === 'num') return `${sign}${p.value}`
    const dice = p.rolls.map((r, j) => (p.kept.includes(j) ? `${r}` : `~${r}~`)).join(', ')
    return `${sign}[${dice}]`
  }).join(' ')
  return multiplier !== 1 ? `(${s}) ×${multiplier}` : s
}

// Teste de perícia/atributo do sistema: rola (atributo) d20 e fica com o maior;
// com atributo 0, rola 2d20 e fica com o menor.
export function testFormula(attrValue, bonus = 0) {
  const a = Number(attrValue) || 0
  const dice = a <= 0 ? '2d20kl1' : `${a}d20kh1`
  const b = Number(bonus) || 0
  return b ? `${dice}${b > 0 ? '+' : ''}${b}` : dice
}

// Dado natural mantido no primeiro grupo de d20 (para indicar crítico/falha).
export function naturalD20(result) {
  const d = result.parts.find((p) => p.type === 'dice' && p.sides === 20)
  if (!d) return null
  return d.kept.length === 1 ? d.rolls[d.kept[0]] : null
}

// Crítico: multiplica só os dados da fórmula de dano (bônus fixos não multiplicam).
export function multiplyDice(formula, mult) {
  const m = Number(mult) || 1
  if (m === 1) return formula
  return String(formula).replace(/(\d*)d(\d+)/gi, (_, n, s) => `${(n === '' ? 1 : Number(n)) * m}d${s}`)
}
