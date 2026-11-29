import type { PrintingCategories, PrintingSaleItem, Transaction } from './types'

export const MAX_SALE_CENTS = 999999999999
export const DEFAULT_PRINTING_CATEGORIES: PrintingCategories = {
  income: ['Religiosos', 'Natal', 'Chaveiros', 'Personagens', 'Decoração', 'Peças funcionais', 'Personalizados', 'Outros'],
  expense: ['Filamentos', 'Embalagens', 'Energia', 'Manutenção', 'Acessórios', 'Serviços', 'Outros'],
}

export function validatePrintingCategories(value: PrintingCategories): PrintingCategories {
  const validate = (names: string[]) => {
    if (!Array.isArray(names) || names.length > 25) throw new Error('Use até 25 categorias por grupo.')
    const result = names.map(name => {
      if (typeof name !== 'string' || !name.trim() || name.trim().length > 60) {
        throw new Error('Cada categoria deve ter entre 1 e 60 caracteres.')
      }
      return name.trim()
    })
    const keys = result.map(name => name.toLocaleLowerCase('pt-BR'))
    if (new Set(keys).size !== keys.length) throw new Error('Existem categorias repetidas no mesmo grupo.')
    return result
  }
  return { income: validate(value.income), expense: validate(value.expense) }
}

export function printingCategoriesFromMetadata(metadata: Record<string, unknown> | undefined): PrintingCategories {
  const value = metadata?.cashflow_printing_categories
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    try { return validatePrintingCategories(value as PrintingCategories) } catch { /* recover defaults */ }
  }
  return { income: [...DEFAULT_PRINTING_CATEGORIES.income], expense: [...DEFAULT_PRINTING_CATEGORIES.expense] }
}

export function parseSaleUnitPrice(value: string): number | null {
  const text = value.trim().replace(/\s/g, '')
  if (text.includes(',') && !/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(text)) return null
  const decimal = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text
  if (!/^\d+(?:\.\d{1,2})?$/.test(decimal)) return null
  const amount = Number(decimal)
  return Number.isFinite(amount) && amount >= 0 && amount <= MAX_SALE_CENTS / 100 ? amount : null
}

export function printingSaleTotals(items: PrintingSaleItem[]) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 50) throw new Error('Inclua de 1 a 50 itens na venda.')
  let totalCents = 0
  let quantity = 0
  const ids = new Set<string>()
  const lineTotals = items.map((item, index) => {
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id)) throw new Error('Confira a identificação dos itens.')
    ids.add(item.id)
    if (typeof item.name !== 'string' || !item.name.trim() || item.name.trim().length > 150) throw new Error('Informe a peça do item ' + (index + 1) + '.')
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 1000000) throw new Error('Informe uma quantidade inteira positiva no item ' + (index + 1) + '.')
    const cents = Math.round(item.unitPrice * 100)
    if (typeof item.unitPrice !== 'number' || !Number.isFinite(item.unitPrice) || item.unitPrice < 0 ||
        !Number.isSafeInteger(cents) || Math.abs(item.unitPrice - cents / 100) > 0.00000001) {
      throw new Error('Informe um valor unitário válido, com até duas casas decimais, no item ' + (index + 1) + '.')
    }
    const subtotal = cents * item.quantity
    if (!Number.isSafeInteger(subtotal) || subtotal > MAX_SALE_CENTS || totalCents + subtotal > MAX_SALE_CENTS) {
      throw new Error('O total da venda ultrapassa o valor permitido.')
    }
    totalCents += subtotal
    quantity += item.quantity
    return subtotal / 100
  })
  return { totalCents, total: totalCents / 100, quantity, lineTotals }
}

export function saleDescription(items: PrintingSaleItem[]) {
  return items.map(item => item.quantity + '× ' + item.name.trim()).join(' + ').slice(0, 500)
}

export function saleItems(transaction: Transaction): PrintingSaleItem[] | null {
  if (transaction.activity !== 'printing_3d' || transaction.type !== 'income' || transaction.printingDetails?.saleVersion !== 1) return null
  const items = transaction.printingDetails.items
  try { printingSaleTotals(items as PrintingSaleItem[]); return items as PrintingSaleItem[] } catch { return null }
}

export function printingProductRanking(transactions: Transaction[]) {
  const totals = new Map<string, { name: string; cents: number; quantity: number | null }>()
  for (const transaction of transactions) {
    if (transaction.activity !== 'printing_3d' || transaction.type !== 'income') continue
    const items = saleItems(transaction)
    const add = (name: string, cents: number, quantity: number | null) => {
      const current = totals.get(name)
      totals.set(name, { name, cents: (current?.cents || 0) + cents,
        quantity: current?.quantity === null || quantity === null ? null : (current?.quantity || 0) + quantity })
    }
    if (items) {
      for (const item of items) add(item.name.trim(), Math.round(item.unitPrice * 100) * item.quantity, item.quantity)
    } else {
      add(transaction.printingDetails?.productName || transaction.description, Math.round(Number(transaction.amount) * 100), null)
    }
  }
  return [...totals.values()].sort((a, b) => b.cents - a.cents)
}
