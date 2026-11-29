'use client'

import { Box, ChevronLeft, ChevronRight, Pencil, Plus, ReceiptText } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import { SummaryCards } from '@/components/summary-cards'
import { formatCurrency, formatDate } from '@/lib/format'
import { printingRows, printingSummary } from '@/lib/printing'
import { printingProductRanking, printingSaleTotals, saleItems } from '@/lib/printing-sale'
import type { Transaction } from '@/lib/types'

interface Props {
  transactions: Transaction[]
  month: number
  year: number
  monthLabel: string
  onPreviousMonth: () => void
  onNextMonth: () => void
  onNew: () => void
  onEdit: (transaction: Transaction) => void
  onHistory: () => void
}

export function PrintingPage({ transactions, month, year, monthLabel, onPreviousMonth, onNextMonth, onNew, onEdit, onHistory }: Props) {
  const summary = printingSummary(transactions, month, year)
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}`
  const rows = printingRows(transactions).filter(row => row.date.startsWith(prefix))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const series = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(year, month - 5 + index, 1)
    return { month: date.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }),
      ...printingSummary(transactions, date.getMonth(), date.getFullYear()) }
  })
  const products = printingProductRanking(rows).slice(0, 5)

  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3"><div className="rounded-xl bg-violet-500/15 p-3 text-violet-400"><Box className="h-6 w-6" /></div>
        <div><h1 className="text-xl font-semibold">Impressão 3D</h1><p className="text-sm text-muted-foreground">Vendas, despesas e resultado do seu negócio.</p></div></div>
      <Button className="bg-violet-600 text-white hover:bg-violet-500" onClick={onNew}><Plus className="mr-1 h-4 w-4" />Novo lançamento 3D</Button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
      <p className="max-w-xl text-sm text-muted-foreground">Aqui aparecem os lançamentos feitos pela função 3D. Seu histórico anterior continua em Transações e Analytics.</p>
      <Button variant="outline" onClick={onHistory}>Abrir histórico completo</Button>
    </div>
    <div className="flex items-center justify-end gap-2">
      <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={onPreviousMonth}><ChevronLeft className="h-4 w-4" /></Button>
      <span className="min-w-36 text-center text-sm font-semibold">{monthLabel}</span>
      <Button variant="ghost" size="icon" aria-label="Próximo mês" onClick={onNextMonth}><ChevronRight className="h-4 w-4" /></Button>
    </div>
    <SummaryCards totalIncome={summary.income} totalExpenses={summary.expenses} balance={summary.balance} />
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="min-w-0 rounded-xl border border-border bg-card p-5 lg:col-span-2">
        <h2 className="font-semibold">Evolução das entradas 3D</h2><p className="mt-1 text-sm text-muted-foreground">Últimos seis meses · valores recebidos</p>
        <div className="mt-6 h-56" role="img" aria-label="Gráfico das entradas mensais de impressão 3D">
          <ResponsiveContainer width="100%" height="100%"><AreaChart data={series} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
            <defs><linearGradient id="printing-revenue" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a78bfa" stopOpacity={0.35} /><stop offset="100%" stopColor="#a78bfa" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
            <XAxis dataKey="month" tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis width={55} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip formatter={(value: number) => [formatCurrency(value), 'Entradas 3D']} contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10 }} />
            <Area type="monotone" dataKey="income" stroke="#a78bfa" strokeWidth={2} fill="url(#printing-revenue)" isAnimationActive={false} />
          </AreaChart></ResponsiveContainer>
        </div>
      </section>
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">Peças mais vendidas</h2><p className="mt-1 text-sm text-muted-foreground">Por valor de venda no mês</p>
        <div className="mt-6 space-y-5">{products.length ? products.map(({ name, cents, quantity }) => <div key={name}>
          <div className="flex justify-between gap-3 text-sm"><span className="truncate">{name}</span><span className="shrink-0 text-violet-400">{formatCurrency(cents / 100)}</span></div>
          <p className="mt-1 text-sm text-muted-foreground">{quantity === null ? 'Quantidade não registrada em todas as vendas' : quantity + (quantity === 1 ? ' peça' : ' peças')}</p>
          <div className="mt-2 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-violet-400" style={{ width: `${cents / products[0].cents * 100}%` }} /></div>
        </div>) : <p className="text-sm text-muted-foreground">Suas peças aparecerão aqui após o primeiro lançamento.</p>}</div>
        <div className="mt-6 border-t border-border pt-4"><p className="text-sm text-muted-foreground">Vendas no mês</p><p className="mt-1 text-2xl font-semibold">{summary.sales}</p></div>
      </section>
    </div>
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="flex items-center gap-2 font-semibold"><ReceiptText className="h-4 w-4 text-violet-400" />Lançamentos 3D do mês</h2>
      {rows.length ? <div className="mt-4 divide-y divide-border">{rows.map(row => <div key={row.id} className="flex items-center gap-3 py-4">
        <div className="min-w-0 flex-1"><p className="break-words text-sm font-medium">{row.description}</p>
          <p className="mt-1 text-sm text-muted-foreground">{formatDate(row.date)}{row.printingDetails?.customerName ? ` · ${row.printingDetails.customerName}` : ''}</p>
          {row.printingDetails?.quoteNumber && <p className="mt-1 text-sm text-violet-400">Orçamento: {row.printingDetails.quoteNumber}</p>}
          {saleItems(row) && <details className="mt-3 rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm text-violet-400">Ver {saleItems(row)!.length} {saleItems(row)!.length === 1 ? 'item' : 'itens'} · {printingSaleTotals(saleItems(row)!).quantity} peças</summary>
            <div className="mt-3 space-y-3">{saleItems(row)!.map(item => <div key={item.id} className="flex flex-wrap justify-between gap-2 text-sm">
              <div><p className="font-medium">{item.name}</p><p className="text-muted-foreground">{item.quantity} × {formatCurrency(item.unitPrice)}{item.category ? ' · ' + item.category : ''}</p></div>
              <span className="font-medium">{formatCurrency(Math.round(item.unitPrice * 100) * item.quantity / 100)}</span>
            </div>)}</div>
          </details>}
        </div>
        <span className={`shrink-0 text-sm font-semibold ${row.type === 'income' ? 'text-income' : 'text-expense'}`}>{row.type === 'income' ? '+' : '−'}{formatCurrency(Number(row.amount))}</span>
        <Button size="icon" variant="ghost" aria-label={`Editar ${row.description}`} onClick={() => onEdit(row)}><Pencil className="h-4 w-4" /></Button>
      </div>)}</div> : <div className="py-12 text-center"><Box className="mx-auto mb-3 h-8 w-8 text-violet-400/60" />
        <p className="font-medium">Nenhum lançamento 3D neste mês</p><p className="mt-2 text-sm text-muted-foreground">Registre sua primeira venda para acompanhar os resultados aqui.</p></div>}
    </section>
    <p className="text-sm text-muted-foreground">O resultado é a diferença entre entradas e despesas registradas. Todos estes valores também compõem o financeiro geral.</p>
  </div>
}
