import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import ts from 'typescript'

const nodeRequire = createRequire(import.meta.url)
export function loadTS(path) {
  const url = path instanceof URL ? path : new URL(path, import.meta.url)
  const source = readFileSync(url, 'utf8')
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const exports = {}
  const localRequire = specifier => specifier.startsWith('.')
    ? loadTS(new URL(specifier.endsWith('.ts') ? specifier : specifier + '.ts', url))
    : nodeRequire(specifier)
  new Function('exports', 'require', compiled)(exports, localRequire)
  return exports
}
