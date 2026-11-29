import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTS } from './load-ts.mjs'

const { printingSaleTotals, parseSaleUnitPrice, saleDescription, saleItems, printingProductRanking,
  printingCategoriesFromMetadata, validatePrintingCategories } = loadTS('../lib/printing-sale.ts')
const { transactionWriteFields, mapTransactionFromDB } = loadTS('../lib/transaction-persistence.ts')
const { printingSummary } = loadTS('../lib/printing.ts')
const items = [
  { id: 'jesus', name: 'Mini Jesus', quantity: 10, unitPrice: 5.5, category: 'Religiosos' },
  { id: 'maria', name: 'Mini Maria', quantity: 2, unitPrice: 10, category: 'Religiosos' },
  { id: 'noel', name: 'Mini Papai Noel', quantity: 2, unitPrice: 13.5, category: 'Natal' },
]
const sale = { id: 'sale', createdAt: '2026-11-29T10:00:00Z', date: '2026-11-29', type: 'income',
  description: saleDescription(items), amount: 102, activity: 'printing_3d',
  printingDetails: { saleVersion: 1, paymentStatus: 'paid', quoteNumber: 'CT-20261129-001',
    customerName: 'Cliente fictício', paymentMethod: 'Pix', items } }

test('10 Mini Jesus + 2 Mini Maria + 2 Mini Papai Noel formam uma venda de R$102', () => {
  assert.deepEqual(printingSaleTotals(items), { totalCents: 10200, total: 102, quantity: 14, lineTotals: [55, 20, 27] })
  assert.deepEqual(printingSummary([sale], 10, 2026), { income: 102, expenses: 0, balance: 102, sales: 1 })
  assert.equal(transactionWriteFields(sale, true).amount, 102)
})

test('orçamento, itens, categorias e preços sobrevivem à gravação e leitura', () => {
  const fields = transactionWriteFields(sale, true)
  const mapped = mapTransactionFromDB({ ...fields, id: sale.id, created_at: sale.createdAt })
  assert.deepEqual(mapped.printingDetails, sale.printingDetails)
  assert.deepEqual(saleItems(mapped), items)
  assert.equal(mapped.date, sale.date)
})

test('o valor financeiro divergente dos itens é rejeitado antes do envio', () => {
  for (const amount of [101, 102.01, NaN, Infinity]) {
    assert.throws(() => transactionWriteFields({ ...sale, amount }, true))
  }
})

test('o total não acumula erro de centavos', () => {
  const totals = printingSaleTotals([{ id: 'a', name: 'A', quantity: 3, unitPrice: 0.1 }, { id: 'b', name: 'B', quantity: 2, unitPrice: 0.2 }])
  assert.equal(totals.totalCents, 70)
  assert.equal(totals.total, 0.7)
})

test('quantidade fracionada, zero, negativa, infinita ou em texto é rejeitada', () => {
  for (const quantity of [0, -1, 1.5, Infinity, NaN, '10', 1000001]) {
    assert.throws(() => printingSaleTotals([{ ...items[0], quantity }]))
  }
})

test('preço inválido, linhas repetidas, item vazio e total acima do banco são rejeitados', () => {
  for (const unitPrice of [-1, 1.001, Infinity, NaN, '5.50']) {
    assert.throws(() => printingSaleTotals([{ ...items[0], unitPrice }]))
  }
  assert.throws(() => printingSaleTotals([]))
  assert.throws(() => printingSaleTotals([items[0], items[0]]))
  assert.throws(() => printingSaleTotals([{ ...items[0], name: ' ' }]))
  assert.throws(() => printingSaleTotals([{ ...items[0], quantity: 1000000, unitPrice: 9999999999.99 }]))
})

test('um brinde pode ter preço zero, mas não pode gerar venda de total zero', () => {
  assert.equal(parseSaleUnitPrice('0,00'), 0)
  assert.equal(printingSaleTotals([{ ...items[0], unitPrice: 0 }, items[1]]).total, 20)
  assert.throws(() => transactionWriteFields({ ...sale, amount: 0, printingDetails: {
    ...sale.printingDetails, items: [{ ...items[0], unitPrice: 0 }] } }, true))
})

test('venda detalhada não pode ser transformada em despesa', () => {
  assert.throws(() => transactionWriteFields({ ...sale, type: 'expense' }))
})

test('os cinco lançamentos antigos não recebem quantidades ou itens inventados', () => {
  const old = Array.from({ length: 5 }, (_, index) => ({ id: 'old-' + index, date: '2026-11-27', type: 'income',
    amount: 180, description: 'Venda anterior', activity: 'printing_3d',
    printingDetails: { productName: 'Peça antiga', category: 'Categoria antiga', extra: 'preservar' } }))
  const before = structuredClone(old)
  for (const row of old) {
    assert.equal(saleItems(row), null)
    assert.deepEqual(transactionWriteFields(row).printing_details, row.printingDetails)
    assert.ok(!('items' in row.printingDetails))
  }
  assert.deepEqual(old, before)
})

test('ranking usa cada item e seu preço sem repetir o total da venda', () => {
  const ranking = printingProductRanking([sale])
  assert.equal(ranking.reduce((sum, item) => sum + item.cents, 0), 10200)
  assert.equal(ranking.find(item => item.name === 'Mini Jesus').quantity, 10)
  assert.equal(ranking.find(item => item.name === 'Mini Maria').cents, 2000)
})

test('ranking antigo conserva receita sem inventar quantidade', () => {
  const old = { ...sale, amount: 30, printingDetails: { productName: 'Mini Jesus' } }
  const ranking = printingProductRanking([sale, old])
  assert.equal(ranking.find(item => item.name === 'Mini Jesus').cents, 8500)
  assert.equal(ranking.find(item => item.name === 'Mini Jesus').quantity, null)
})

test('configurar categorias não altera snapshots das vendas salvas', () => {
  const before = structuredClone(sale)
  const custom = validatePrintingCategories({ income: ['Colecionáveis', 'Religiosos'], expense: ['Filamentos'] })
  assert.deepEqual(printingCategoriesFromMetadata({ cashflow_printing_categories: custom }), custom)
  custom.income.splice(1, 1)
  assert.equal(sale.printingDetails.items[0].category, 'Religiosos')
  assert.deepEqual(sale, before)
})

test('categorias vazias são permitidas, duplicadas e malformadas são rejeitadas', () => {
  assert.deepEqual(validatePrintingCategories({ income: [], expense: [] }), { income: [], expense: [] })
  assert.throws(() => validatePrintingCategories({ income: ['Natal', ' natal '], expense: [] }))
  assert.throws(() => validatePrintingCategories({ income: [''], expense: [] }))
  assert.throws(() => validatePrintingCategories({ income: ['x'.repeat(61)], expense: [] }))
  assert.equal(printingCategoriesFromMetadata({ cashflow_printing_categories: 'erro' }).income.includes('Religiosos'), true)
})

test('valores unitários aceitam formato brasileiro, sem truncar casas ou interpretar negativos', () => {
  assert.equal(parseSaleUnitPrice('1.234,56'), 1234.56)
  assert.equal(parseSaleUnitPrice('13,50'), 13.5)
  for (const value of ['-1', '', '2,333', '1.234', '5xyz']) assert.equal(parseSaleUnitPrice(value), null)
})
