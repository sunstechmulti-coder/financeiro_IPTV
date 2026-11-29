import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'

const root = process.cwd()
const baseline = mkdtempSync(resolve(tmpdir(), 'cashflow-types-'))
const base = 'b67f37c6b2ad2d28ed16d1b3952ba4ea5c350e7b'
try {
  const paths = execFileSync('git', ['ls-tree', '-r', '--name-only', base], { encoding: 'utf8' }).trim().split('\n')
  for (const path of paths) {
    if (!/^(?:(?:app|components|hooks|lib|tests)\/.*\.tsx?$|tsconfig\.json$|next-env\.d\.ts$|package\.json$)/.test(path)) continue
    const target = resolve(baseline, path)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, execFileSync('git', ['show', base + ':' + path]))
  }
  if (existsSync(resolve(root, '.next/types'))) cpSync(resolve(root, '.next/types'), resolve(baseline, '.next/types'), { recursive: true })
  // Generated route declarations use absolute imports; point the base copy to its own original handlers.
  const generated = execFileSync(process.execPath, ['-e', `const fs=require('fs'),p=require('path');function visit(d){if(!fs.existsSync(d))return;for(const x of fs.readdirSync(d)){const f=p.join(d,x);if(fs.statSync(f).isDirectory())visit(f);else if(f.endsWith('.ts'))fs.writeFileSync(f,fs.readFileSync(f,'utf8').split(process.argv[1]).join(process.argv[2]));}}visit(p.join(process.argv[2],'.next/types'));`, root, baseline])
  symlinkSync(resolve(root, 'node_modules'), resolve(baseline, 'node_modules'), 'dir')
  const tsc = resolve(root, 'node_modules/typescript/bin/tsc')
  const run = directory => spawnSync(process.execPath, [tsc, '--project', resolve(directory, 'tsconfig.json'), '--noEmit', '--incremental', 'false', '--pretty', 'false'], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 })
  const before = run(baseline), after = run(root)
  for (const result of [before, after]) if (result.error || result.signal || result.status === null || result.status > 2) throw result.error || new Error(result.stderr || 'TypeScript could not run')
  const diagnostics = output => {
    const counts = new Map()
    for (const line of output.split('\n')) {
      if (!line.includes('error TS')) continue
      let [path, ...messageParts] = line.split(': error TS')
      path = path.replace(/\(\d+,\d+\)$/, '')
      const match = path.match(/(?:app|components|hooks|lib|tests|\.next)\//)
      if (match) path = path.slice(match.index)
      const message = messageParts.join(': error TS').split(root).join('<checkout>').split(baseline).join('<checkout>')
      const key = path + ': error TS' + message
      counts.set(key, (counts.get(key) || 0) + 1)
    }
    return counts
  }
  const previous = diagnostics(before.stdout), current = diagnostics(after.stdout)
  const added = [...current].filter(([key, count]) => count > (previous.get(key) || 0))
  console.log('Baseline diagnostics:', [...previous.values()].reduce((a,b)=>a+b,0))
  console.log('Current diagnostics:', [...current.values()].reduce((a,b)=>a+b,0))
  console.log('New diagnostics:', added.length)
  if (added.length) { for (const [message] of added) console.error(message); process.exitCode = 1 }
} finally { rmSync(baseline, { recursive: true, force: true }) }
