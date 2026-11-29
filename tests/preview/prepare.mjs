import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const destination = resolve(process.argv[2] || `${source}/../financeiro-3d-preview`)
if (destination === source || !destination.startsWith(`${dirname(source)}/`)) throw new Error('Use a separate sibling review checkout')
await mkdir(destination, { recursive: true })
// Allow-list source files. Never copy credentials, .env, memory, or Git state.
const paths = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: source, encoding: 'utf8' }).trim().split('\n')
for (const path of paths) {
  if (!/^(?:components\/|hooks\/|lib\/|public\/|app\/globals\.css$|app\/layout\.tsx$|package\.json$|pnpm-lock\.yaml$|tsconfig\.json$|postcss\.config\.mjs$|next-env\.d\.ts$|next\.config\.mjs$)/.test(path)) continue
  await mkdir(dirname(resolve(destination, path)), { recursive: true })
  await cp(resolve(source, path), resolve(destination, path))
}
await cp(resolve(source, 'tests/preview/supabase-client.ts'), resolve(destination, 'lib/supabase/client.ts'))
let layout = await readFile(resolve(destination, 'app/layout.tsx'), 'utf8')
layout = layout.replace(/import \{ Geist, Geist_Mono \} from 'next\/font\/google'\n/, '').replace(/^const _geist.*\n/gm, '')
// Use the system sans font in the offline test copy; production keeps Geist.
layout = layout.replace('className="font-sans antialiased"', 'className="font-sans antialiased" style={{ fontFamily: "Arial, sans-serif" }}')
await writeFile(resolve(destination, 'app/layout.tsx'), layout)
await writeFile(resolve(destination, 'middleware.ts'), "import { NextResponse } from 'next/server'\nexport function middleware() { return NextResponse.next() }\n")
await mkdir(resolve(destination, 'app/api/account/whatsapp'), { recursive: true })
await writeFile(resolve(destination, 'app/api/account/whatsapp/route.ts'), `export function GET() { return Response.json({ profile: { id: 'review-admin', email: 'admin@example.test', role: 'admin', whatsapp_number: '' } }) }`)
await writeFile(resolve(destination, 'app/page.tsx'), `'use client'
import { useEffect, useState } from 'react'
import { CashFlowDashboard } from '@/components/cash-flow-dashboard'
export default function Review() {
  const [failure, setFailure] = useState(false)
  useEffect(() => { document.documentElement.classList.add('dark'); localStorage.removeItem('cashflow-review-fail') }, [])
  return <><aside className="border-b border-amber-500/30 bg-amber-500/10 p-3 text-center text-sm text-amber-400">
    Prévia de teste · dados fictícios · sem conexão com seu banco
    <label className="ml-4 inline-flex items-center gap-2"><input type="checkbox" checked={failure}
      onChange={event => { setFailure(event.target.checked); localStorage.setItem('cashflow-review-fail', String(event.target.checked)) }} />Simular falha ao salvar</label>
  </aside><CashFlowDashboard subscription={{ id: 'review-subscription', user_id: 'review-admin', plan_type: 'annual', started_at: '2026-01-01', expires_at: null, first_access_at: '2026-01-01', is_active: true, user_role: 'admin', access_mode: 'admin' }} /></>
}
`)
await writeFile(resolve(destination, '.env.local'), 'NEXT_PUBLIC_SUPABASE_URL=https://example.invalid\nNEXT_PUBLIC_SUPABASE_ANON_KEY=synthetic-placeholder\n')
// The managed preview passes Vite-style arguments. Adapt them only in this
// isolated checkout, keeping the application's normal Next dev command intact.
const manifest = JSON.parse(await readFile(resolve(destination, 'package.json'), 'utf8'))
manifest.scripts.dev = 'node review-dev.mjs'
await writeFile(resolve(destination, 'package.json'), JSON.stringify(manifest, null, 2))
await writeFile(resolve(destination, 'review-dev.mjs'), `import { spawn } from 'node:child_process'
const args = process.argv.slice(2).filter(arg => arg !== '--strictPort').map(arg => arg === '--host' ? '--hostname' : arg)
const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', ...args], { stdio: 'inherit' })
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal))
child.on('exit', code => process.exit(code || 0))
`)
console.log(`Isolated review checkout: ${destination}`)
