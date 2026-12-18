// Lê os dados (listas e objetos literais) de um arquivo JavaScript já compilado,
// sem executar o código: o arquivo é analisado e só valores fixos são montados.
import * as acorn from 'acorn'

const UNK = Symbol('desconhecido')

function evalNode(n, scope) {
  switch (n.type) {
    case 'Literal': return n.value
    case 'TemplateLiteral': {
      let s = ''
      for (let i = 0; i < n.quasis.length; i++) {
        s += n.quasis[i].value.cooked
        if (i < n.expressions.length) {
          const v = evalNode(n.expressions[i], scope)
          if (v === UNK) return UNK
          s += v
        }
      }
      return s
    }
    case 'UnaryExpression': {
      const v = evalNode(n.argument, scope)
      if (v === UNK) return UNK
      if (n.operator === '!') return !v
      if (n.operator === '-') return -v
      if (n.operator === '+') return +v
      if (n.operator === 'void') return undefined
      return UNK
    }
    case 'ArrayExpression': {
      const out = []
      for (const e of n.elements) {
        if (!e) { out.push(null); continue }
        if (e.type === 'SpreadElement') {
          const v = evalNode(e.argument, scope)
          if (!Array.isArray(v)) return UNK
          out.push(...v)
        } else {
          const v = evalNode(e, scope)
          if (v === UNK) return UNK
          out.push(v)
        }
      }
      return out
    }
    case 'ObjectExpression': {
      const o = {}
      for (const p of n.properties) {
        if (p.type === 'SpreadElement') {
          const v = evalNode(p.argument, scope)
          if (!v || typeof v !== 'object') return UNK
          Object.assign(o, v)
          continue
        }
        if (p.computed || p.kind !== 'init' || p.method) return UNK
        const k = p.key.type === 'Identifier' ? p.key.name : p.key.value
        const v = evalNode(p.value, scope)
        if (v === UNK) return UNK
        o[k] = v
      }
      return o
    }
    case 'Identifier':
      if (n.name === 'undefined') return undefined
      return Object.prototype.hasOwnProperty.call(scope, n.name) ? scope[n.name] : UNK
    case 'MemberExpression': {
      const o = evalNode(n.object, scope)
      if (o === UNK || o == null || typeof o !== 'object') return UNK
      const k = n.computed ? evalNode(n.property, scope) : n.property.name
      if (k === UNK) return UNK
      return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : UNK
    }
    case 'BinaryExpression': {
      if (n.operator !== '+') return UNK
      const a = evalNode(n.left, scope)
      const b = evalNode(n.right, scope)
      if (a === UNK || b === UNK) return UNK
      return a + b
    }
    case 'ParenthesizedExpression': return evalNode(n.expression, scope)
    default: return UNK
  }
}


// Devolve { nomeDaVariável: valor } com tudo o que foi possível montar,
// e `exports`: { nomeExportado: nomeLocal }.
export function avaliarModulo(codigo) {
  const ast = acorn.parse(codigo, { ecmaVersion: 'latest', sourceType: 'module' })
  const decls = []
  const exports = {}
  // Só declarações do nível de cima do módulo: dentro de funções os nomes curtos se repetem.
  for (const st of ast.body) {
    const decl = st.type === 'ExportNamedDeclaration' ? st.declaration : st
    if (decl?.type === 'VariableDeclaration') {
      for (const d of decl.declarations) if (d.id.type === 'Identifier' && d.init) decls.push(d)
    }
    if (st.type === 'ExportNamedDeclaration' && !st.declaration) {
      for (const s of st.specifiers) exports[s.exported.name ?? s.exported.value] = s.local.name
    }
  }
  const scope = Object.create(null)
  // Algumas listas usam outras declaradas depois; repete até não mudar nada.
  for (let pass = 0; pass < 6; pass++) {
    let mudou = false
    for (const d of decls) {
      if (Object.prototype.hasOwnProperty.call(scope, d.id.name)) continue
      const v = evalNode(d.init, scope)
      if (v !== UNK) { scope[d.id.name] = v; mudou = true }
    }
    if (!mudou) break
  }
  return { valores: scope, exports }
}
