// Synthetic browser-only Supabase substitute for the isolated review checkout.
// This file is never imported by the production app.
type Row = Record<string, any>
type Listener = (event: string, session: any) => void
const listeners = new Set<Listener>()
const owner = 'review-admin'
const initial: Record<string, Row[]> = {
  transactions: [
    { id: 'legacy-march', user_id: owner, date: '2026-03-31', type: 'income', description: 'Plano antigo · Março', amount: 30, server_id: 'server-box', credits_delta: -0.5, unit_cost_snapshot: 7, cost_snapshot: 3.5, profit_snapshot: 26.5, created_at: '2026-03-31T12:00:00Z', activity: null },
    { id: 'legacy-october', user_id: owner, date: '2026-10-27', type: 'income', description: 'Plano antigo · Outubro', amount: 180, server_id: 'server-box', credits_delta: -1, created_at: '2026-10-27T12:00:00Z', activity: null },
    { id: 'legacy-iptv', user_id: owner, date: '2026-11-27', type: 'income', description: 'Vendas IPTV de exemplo', amount: 18885.5, server_id: 'server-box', credits_delta: -1, unit_cost_snapshot: 4.1, cost_snapshot: 4.1, profit_snapshot: 18881.4, created_at: '2026-11-27T12:00:00Z', activity: null },
    { id: 'legacy-manual', user_id: owner, date: '2026-11-26', type: 'income', description: 'Venda manual antiga', amount: 180, created_at: '2026-11-26T12:00:00Z', activity: null },
    { id: 'legacy-expense', user_id: owner, date: '2026-11-24', type: 'expense', description: 'Despesas de exemplo', amount: 9459.16, created_at: '2026-11-24T12:00:00Z', activity: null },
    { id: 'printing-one', user_id: owner, date: '2026-11-26', type: 'income', description: 'Chaveiros personalizados', amount: 180, activity: 'printing_3d', printing_details: { customerName: 'Cliente de exemplo A', productName: 'Chaveiros', paymentMethod: 'Pix' }, created_at: '2026-11-26T14:00:00Z' },
    { id: 'printing-two', user_id: owner, date: '2026-11-25', type: 'income', description: 'Miniaturas personalizadas', amount: 200, activity: 'printing_3d', printing_details: { customerName: 'Cliente de exemplo B', productName: 'Miniaturas', paymentMethod: 'Pix' }, created_at: '2026-11-25T14:00:00Z' },
    { id: 'printing-cost', user_id: owner, date: '2026-11-24', type: 'expense', description: 'Filamentos', amount: 45, activity: 'printing_3d', printing_details: { category: 'Filamentos' }, created_at: '2026-11-24T14:00:00Z' },
  ],
  servidores: [
    { id: 'server-box', user_id: owner, nome: 'BOX', custo_unitario: 4.1, credits_balance: 60.68, risk_credits: 3 },
    { id: 'server-brpro', user_id: owner, nome: 'BR PRO', custo_unitario: 5, credits_balance: 94.9, risk_credits: 3 },
    { id: 'server-brazil', user_id: owner, nome: 'BRAZIL', custo_unitario: 7, credits_balance: 1.3, risk_credits: 3 },
  ],
  planos: [{ id: 'plan', user_id: owner, codigo: 'BOX1', descricao: 'Mensal BOX', servidor_id: 'server-box', tipo: 'novo', meses: 1, validade_tipo: 'meses', validade_quantidade: 1, creditos: 1, valor_venda: 30, custo: 4.1 }],
  credit_movements: [], saidas_rapidas: [], activation_products: [], activation_transactions: [], revenda_grupos: [],
}

let state: { tables: Record<string, Row[]>; enabled: boolean; categories?: unknown } | undefined
function reviewState() {
  if (!state) {
    try { state = JSON.parse(localStorage.getItem('cashflow-review-state') || 'null') || undefined } catch { /* new review */ }
    state ||= { tables: structuredClone(initial), enabled: false }
  }
  return state
}
function persist() { localStorage.setItem('cashflow-review-state', JSON.stringify(reviewState())) }
function user() {
  const ordinary = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('role') === 'user'
  return { id: ordinary ? 'review-user' : owner, email: ordinary ? 'user@example.test' : 'admin1@sunstech.com',
    user_metadata: { cashflow_printing_3d: ordinary ? true : reviewState().enabled, cashflow_printing_categories: reviewState().categories } }
}

class Query {
  filters: [string, unknown][] = []
  operation = 'select'
  payload: Row = {}
  sort?: string
  ascending = true
  slice?: [number, number]
  result?: { data: any; error: any }
  constructor(readonly table: string) {}
  select() { return this }
  eq(key: string, value: unknown) { this.filters.push([key, value]); return this }
  order(key: string, options?: { ascending: boolean }) { this.sort = key; this.ascending = options?.ascending !== false; return this }
  range(from: number, to: number) { this.slice = [from, to]; return this }
  insert(payload: Row) { this.operation = 'insert'; this.payload = payload; return this }
  update(payload: Row) { this.operation = 'update'; this.payload = payload; return this }
  delete() { this.operation = 'delete'; return this }
  async run(single = false) {
    if (this.result) return this.result
    const database = reviewState().tables
    const rows = database[this.table] || []
    let found = rows.filter(row => this.filters.every(([key, value]) => row[key] === value))
    if (user().id !== owner) found = found.filter(row => row.activity !== 'printing_3d')
    if (this.operation !== 'select') {
      if (localStorage.getItem('cashflow-review-fail') === 'true') {
        return this.result = { data: null, error: { message: 'Synthetic failure' } }
      }
      if (this.operation === 'insert') {
        const row = { ...this.payload, id: crypto.randomUUID(), created_at: new Date().toISOString() }
        database[this.table] = [row, ...rows]; found = [row]
      } else if (this.operation === 'update') {
        for (const row of found) Object.assign(row, this.payload)
      } else database[this.table] = rows.filter(row => !found.includes(row))
      persist()
    }
    if (this.sort) found.sort((a, b) => String(a[this.sort!]).localeCompare(String(b[this.sort!])) * (this.ascending ? 1 : -1))
    if (this.slice) found = found.slice(this.slice[0], this.slice[1] + 1)
    return this.result = { data: structuredClone(single ? found[0] ?? null : found), error: null }
  }
  single() { return this.run(true) }
  then(resolve: (value: any) => any, reject: (reason: any) => any) { return this.run().then(resolve, reject) }
}

const client = {
  from: (table: string) => new Query(table),
  rpc: async (name: string) => ({ data: name === 'is_admin' && user().id === owner, error: null }),
  auth: {
    getUser: async () => ({ data: { user: user() }, error: null }),
    onAuthStateChange: (listener: Listener) => {
      listeners.add(listener)
      return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } }
    },
    updateUser: async ({ data }: { data: Row }) => {
      if ('cashflow_printing_3d' in data) reviewState().enabled = data.cashflow_printing_3d === true
      if ('cashflow_printing_categories' in data) reviewState().categories = data.cashflow_printing_categories
      persist()
      for (const listener of listeners) listener('USER_UPDATED', { user: user() })
      return { data: { user: user() }, error: null }
    },
    signOut: async () => { for (const listener of listeners) listener('SIGNED_OUT', null) },
  },
}
export function createClient() { return client as any }
