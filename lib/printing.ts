import type { Transaction } from './types'

// This preference controls presentation only. Authorization comes from is_admin + RLS.
export function printingPreference(metadata: Record<string, unknown> | undefined) {
  return metadata?.cashflow_printing_3d === true
}

export function printingRows(transactions: Transaction[]) {
  return transactions.filter(transaction => transaction.activity === 'printing_3d')
}

export function printingSummary(transactions: Transaction[], month: number, year: number) {
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}`
  const rows = printingRows(transactions).filter(transaction => transaction.date.startsWith(prefix))
  let income = 0
  let expenses = 0
  let sales = 0
  for (const row of rows) {
    const cents = Math.round(Number(row.amount) * 100)
    if (row.type === 'income') { income += cents; sales++ }
    else expenses += cents
  }
  return { income: income / 100, expenses: expenses / 100, balance: (income - expenses) / 100, sales }
}

export function parsePrintingAmount(value: string) {
  const normalized = value.trim().replace(/\s/g, '')
  if (normalized.includes(',') && !/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(normalized)) return null
  const decimal = normalized.includes(',') ? normalized.replace(/\./g, '').replace(',', '.') : normalized
  if (!/^\d+(?:\.\d{1,2})?$/.test(decimal)) return null
  const amount = Number(decimal)
  return Number.isFinite(amount) && amount > 0 && amount <= 9999999999.99 ? amount : null
}
