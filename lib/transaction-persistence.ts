import type { Transaction } from './types'
import { printingSaleTotals } from './printing-sale'

type TransactionInput = Omit<Transaction, 'id' | 'createdAt'>

// Missing fields in an edit mean "keep the saved value", never "erase history".
export function transactionWriteFields(transaction: TransactionInput, creating = false) {
  if (transaction.activity === 'printing_3d' &&
      (transaction.serverId || Number(transaction.creditsDelta ?? 0) !== 0)) {
    throw new Error('Uma venda 3D não pode movimentar créditos de servidor.')
  }

  if (transaction.activity === 'printing_3d' && transaction.printingDetails?.saleVersion === 1) {
    if (transaction.type !== 'income') throw new Error('Os itens de uma venda pertencem a uma entrada recebida.')
    const totals = printingSaleTotals(transaction.printingDetails.items!)
    if (!Number.isFinite(transaction.amount) || totals.totalCents < 1 || Math.abs(transaction.amount * 100 - totals.totalCents) > 0.00001) {
      throw new Error('O total recebido deve corresponder à soma dos itens.')
    }
  }

  const fields: Record<string, unknown> = {
    date: transaction.date,
    type: transaction.type,
    description: transaction.description,
    amount: transaction.amount,
  }
  for (const [column, value] of [
    ['server_id', transaction.serverId],
    ['credits_delta', transaction.creditsDelta],
    ['unit_cost_snapshot', transaction.unitCostSnapshot],
    ['cost_snapshot', transaction.costSnapshot],
    ['profit_snapshot', transaction.profitSnapshot],
  ] as const) {
    if (creating || value !== undefined) fields[column] = value ?? null
  }

  // Tag new entries only. An old entry keeps NULL, including when it is edited.
  if (creating) fields.activity = transaction.activity ?? 'iptv'
  else if (transaction.activity !== undefined) fields.activity = transaction.activity

  if (creating && transaction.expressPlanCode) {
    fields.express_plan_code = transaction.expressPlanCode
  }
  if (transaction.customerName !== undefined) {
    fields.customer_name = transaction.customerName.trim() || null
  }
  if (transaction.printingDetails !== undefined) {
    fields.printing_details = transaction.printingDetails
  }
  return fields
}

export function mapTransactionFromDB(data: Record<string, any>): Transaction {
  return {
    id: data.id,
    date: data.date,
    type: data.type,
    description: data.description,
    expressPlanCode: data.express_plan_code ?? undefined,
    customerName: data.customer_name ?? undefined,
    amount: data.amount,
    createdAt: data.created_at,
    serverId: data.server_id,
    creditsDelta: data.credits_delta,
    unitCostSnapshot: data.unit_cost_snapshot,
    costSnapshot: data.cost_snapshot,
    profitSnapshot: data.profit_snapshot,
    activity: data.activity ?? null,
    printingDetails: data.printing_details ?? null,
  }
}
