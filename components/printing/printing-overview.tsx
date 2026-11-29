'use client'

import { Box, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatCurrency } from '@/lib/format'
import { printingSummary } from '@/lib/printing'
import type { Transaction } from '@/lib/types'

interface Props {
  transactions: Transaction[]
  month: number
  year: number
  onNew: () => void
  onView: () => void
}

export function PrintingOverview({ transactions, month, year, onNew, onView }: Props) {
  const summary = printingSummary(transactions, month, year)
  return <section aria-label="Resumo de impressão 3D" className="rounded-xl border border-violet-500/30 bg-violet-500/[0.05] p-5">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-violet-500/15 p-3 text-violet-400"><Box className="h-6 w-6" /></div>
        <div><h2 className="font-semibold">Impressão 3D</h2>
          <p className="text-sm text-muted-foreground">{summary.sales} {summary.sales === 1 ? 'venda registrada' : 'vendas registradas'} no mês</p></div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" onClick={onView}>Ver detalhes</Button>
        <Button type="button" className="bg-violet-600 text-white hover:bg-violet-500" onClick={onNew}><Plus className="mr-1 h-4 w-4" />Novo lançamento 3D</Button>
      </div>
    </div>
    <div className="mt-5 grid gap-4 sm:grid-cols-3">
      {[
        ['Entradas 3D', summary.income, 'text-income'],
        ['Saídas 3D', summary.expenses, 'text-expense'],
        ['Resultado 3D', summary.balance, 'text-violet-400'],
      ].map(([label, value, color]) => <div key={String(label)}><p className="text-sm text-muted-foreground">{label}</p>
        <p className={`mt-1 text-xl font-semibold ${color}`}>{formatCurrency(Number(value))}</p></div>)}
    </div>
    <p className="mt-4 text-sm text-muted-foreground">Estes valores já estão incluídos no total financeiro do mês.</p>
  </section>
}
