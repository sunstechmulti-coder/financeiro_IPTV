import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

function loadTS(path) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const exports = {}
  new Function('exports', compiled)(exports)
  return exports
}
const { transactionWriteFields, mapTransactionFromDB } = loadTS('../lib/transaction-persistence.ts')
const { printingRows, printingSummary, parsePrintingAmount, printingPreference } = loadTS('../lib/printing.ts')

const original = {
  id: 'old-iptv', user_id: 'owner', date: '2026-03-31', type: 'income',
  description: 'Plano antigo', amount: 30, server_id: 'server', credits_delta: -0.5,
  unit_cost_snapshot: 7, cost_snapshot: 3.5, profit_snapshot: 26.5,
  created_at: '2026-03-31T18:15:00Z', updated_at: '2026-03-31T18:15:00Z',
  activity: null, printing_details: null,
}

test('editar histórico mantém data, atividade vazia, créditos fracionados e custos originais', () => {
  const before = structuredClone(original)
  const mapped = mapTransactionFromDB(original)
  const update = transactionWriteFields({ ...mapped, description: 'Descrição corrigida' })
  assert.deepEqual(update, {
    date: before.date, type: before.type, description: 'Descrição corrigida', amount: before.amount,
    server_id: before.server_id, credits_delta: before.credits_delta,
    unit_cost_snapshot: before.unit_cost_snapshot, cost_snapshot: before.cost_snapshot,
    profit_snapshot: before.profit_snapshot, activity: null, printing_details: null,
  })
  assert.equal(mapped.createdAt, before.created_at)
  assert.deepEqual(original, before)
  assert.ok(!('created_at' in update))
  assert.ok(!('user_id' in update))
})

test('uma edição parcial não apaga campos financeiros nem reclassifica um registro', () => {
  const update = transactionWriteFields({ date: original.date, type: 'income', description: 'Correção', amount: 35 })
  for (const key of ['activity', 'printing_details', 'server_id', 'credits_delta', 'unit_cost_snapshot', 'cost_snapshot', 'profit_snapshot']) {
    assert.ok(!(key in update), `${key} must remain untouched`)
  }
})

test('somente entradas novas recebem a atividade IPTV por padrão', () => {
  const input = { date: '2026-11-29', type: 'income', description: 'Plano', amount: 30, creditsDelta: -0.25, serverId: 'server' }
  assert.equal(transactionWriteFields(input, true).activity, 'iptv')
  assert.equal(transactionWriteFields(input, true).credits_delta, -0.25)
  assert.ok(!('activity' in transactionWriteFields(input)))
})

test('nova venda 3D é gravada sem servidor nem crédito', () => {
  const fields = transactionWriteFields({ date: '2026-11-29', type: 'income', description: 'Miniatura', amount: 40,
    activity: 'printing_3d', printingDetails: { customerName: 'Exemplo', productName: 'Miniatura', paymentMethod: 'Pix' } }, true)
  assert.equal(fields.server_id, null)
  assert.equal(fields.credits_delta, null)
  assert.equal(fields.activity, 'printing_3d')
  assert.equal(fields.amount, 40)
})

test('3D rejeita vínculos que poderiam consumir ou devolver créditos', () => {
  const input = { date: '2026-11-29', type: 'income', description: 'Peça', amount: 40, activity: 'printing_3d' }
  for (const extra of [{ serverId: 'server' }, { creditsDelta: -0.25 }, { creditsDelta: 1 }, { creditsDelta: NaN }]) {
    assert.throws(() => transactionWriteFields({ ...input, ...extra }, true))
  }
})

test('edição 3D conserva metadados adicionais e datas de origem', () => {
  const row = { ...original, server_id: null, credits_delta: null, activity: 'printing_3d',
    printing_details: { productName: 'Peça', extra: { reference: 'ABC' } } }
  const mapped = mapTransactionFromDB(row)
  assert.equal(mapped.date, original.date)
  assert.equal(mapped.createdAt, original.created_at)
  assert.deepEqual(transactionWriteFields(mapped).printing_details, row.printing_details)
})

test('o resumo 3D não reclassifica nem remove o histórico fornecido', () => {
  const rows = [mapTransactionFromDB(original),
    { id: 'manual', date: '2026-11-29', type: 'income', amount: 180, description: 'Venda manual antiga', activity: null },
    { id: 'new', date: '2026-11-29', type: 'income', amount: 0.1, activity: 'printing_3d' },
    { id: 'new2', date: '2026-11-29', type: 'income', amount: 0.2, activity: 'printing_3d' },
    { id: 'cost', date: '2026-11-29', type: 'expense', amount: 0.05, activity: 'printing_3d' },
    { id: 'previous', date: '2026-10-29', type: 'income', amount: 200, activity: 'printing_3d' }]
  const before = structuredClone(rows)
  assert.deepEqual(printingSummary(rows, 10, 2026), { income: 0.3, expenses: 0.05, balance: 0.25, sales: 2 })
  assert.equal(printingRows(rows).length, 4)
  assert.deepEqual(rows, before)
  assert.equal(rows[1].activity, null)
})

test('a preferência do perfil começa desativada e só aceita booleano verdadeiro', () => {
  for (const metadata of [undefined, {}, { cashflow_printing_3d: false }, { cashflow_printing_3d: 'true' }, { role: 'admin' }]) {
    assert.equal(printingPreference(metadata), false)
  }
  assert.equal(printingPreference({ cashflow_printing_3d: true }), true)
})

test('valores brasileiros são interpretados sem truncar nem trocar a escala', () => {
  for (const [input, expected] of [['1.234,56', 1234.56], ['35,00', 35], ['35.50', 35.5], ['0,01', 0.01]]) {
    assert.equal(parsePrintingAmount(input), expected)
  }
  for (const input of ['', '0', '-20', '1,2,3', '3abc', '1.234', '10,999', '10000000000,00']) {
    assert.equal(parsePrintingAmount(input), null)
  }
})
