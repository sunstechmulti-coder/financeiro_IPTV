'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { format } from 'date-fns'
import { Plus, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatCurrency } from '@/lib/format'
import { parsePrintingAmount } from '@/lib/printing'
import { parseSaleUnitPrice, printingCategoriesFromMetadata, printingSaleTotals, saleDescription, saleItems } from '@/lib/printing-sale'
import type { PrintingCategories, PrintingSaleItem, Transaction } from '@/lib/types'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  transaction?: Transaction | null
  categories?: PrintingCategories
  onSave: (transaction: Transaction) => Promise<boolean>
}
interface DraftItem { id: string; name: string; quantity: string; unitPrice: string; category: string }

function CategorySelect({ id, value, options, onChange }: { id: string; value: string; options: string[]; onChange: (value: string) => void }) {
  const choices = value && !options.includes(value) ? [...options, value] : options
  return <Select value={value ? 'name:' + value : 'none'} onValueChange={next => onChange(next === 'none' ? '' : next.slice(5))}>
    <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
    <SelectContent><SelectItem value="none">Sem categoria</SelectItem>
      {choices.map(name => <SelectItem key={name} value={'name:' + name}>{name}{!options.includes(name) ? ' (categoria anterior)' : ''}</SelectItem>)}
    </SelectContent>
  </Select>
}

function draftItems(items: DraftItem[]): PrintingSaleItem[] {
  return items.map((item, index) => {
    if (!/^\d+$/.test(item.quantity)) throw new Error('Informe uma quantidade inteira no item ' + (index + 1) + '.')
    const unitPrice = parseSaleUnitPrice(item.unitPrice)
    if (unitPrice === null) throw new Error('Informe um valor unitário válido no item ' + (index + 1) + '.')
    return { id: item.id, name: item.name.trim(), quantity: Number(item.quantity), unitPrice, category: item.category }
  })
}
function blankItem(name = '', category = ''): DraftItem {
  return { id: crypto.randomUUID(), name, category, quantity: '1', unitPrice: '' }
}

export function PrintingTransactionDialog({ open, onOpenChange, transaction, categories, onSave }: Props) {
  const options = categories || printingCategoriesFromMetadata(undefined)
  const [date, setDate] = useState('')
  const [type, setType] = useState<'income' | 'expense'>('income')
  const [description, setDescription] = useState('')
  const [customer, setCustomer] = useState('')
  const [quote, setQuote] = useState('')
  const [product, setProduct] = useState('')
  const [category, setCategory] = useState('')
  const [payment, setPayment] = useState('Pix')
  const [amount, setAmount] = useState('')
  const [detailed, setDetailed] = useState(true)
  const [items, setItems] = useState<DraftItem[]>([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const inFlight = useRef(false)

  useEffect(() => {
    if (!open) return
    const savedItems = transaction ? saleItems(transaction) : null
    setDate(transaction?.date || format(new Date(), 'yyyy-MM-dd'))
    setType(transaction?.type || 'income')
    setDetailed(!transaction || Boolean(savedItems))
    setDescription(savedItems && transaction?.printingDetails?.descriptionIsCustom !== true ? '' : transaction?.description || '')
    setCustomer(transaction?.printingDetails?.customerName || '')
    setQuote(transaction?.printingDetails?.quoteNumber || '')
    setProduct(transaction?.printingDetails?.productName || '')
    setCategory(transaction?.printingDetails?.category || '')
    setPayment(transaction ? transaction.printingDetails?.paymentMethod || '' : 'Pix')
    setAmount(transaction ? Number(transaction.amount).toFixed(2).replace('.', ',') : '')
    setItems(savedItems ? savedItems.map(item => ({ id: item.id, name: item.name, category: item.category || '',
      quantity: String(item.quantity), unitPrice: item.unitPrice.toFixed(2).replace('.', ',') })) : [blankItem()])
    setError('')
  }, [open, transaction])

  const detailedSale = type === 'income' && detailed
  const invalidStoredItems = transaction?.printingDetails?.saleVersion === 1 && !saleItems(transaction)
  const total = useMemo(() => {
    try { return printingSaleTotals(draftItems(items)) } catch { return null }
  }, [items])
  const automaticDescription = useMemo(() => items.map(item => (item.quantity || '?') + '× ' + (item.name || 'Peça')).join(' + ').slice(0, 500), [items])

  function changeItem(id: string, field: keyof DraftItem, value: string) {
    setItems(previous => previous.map(item => item.id === id ? { ...item, [field]: value } : item))
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || invalidStoredItems) return
    setError('')
    const parsedDate = new Date(date + 'T12:00:00Z')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
      setError('Informe uma data válida.'); return
    }
    let numericAmount: number
    let savedItems: PrintingSaleItem[] | undefined
    let finalDescription = description.trim()
    try {
      if (detailedSale) {
        savedItems = draftItems(items)
        const computed = printingSaleTotals(savedItems)
        if (computed.totalCents <= 0) throw new Error('O total recebido deve ser maior que zero.')
        numericAmount = computed.total
        finalDescription ||= saleDescription(savedItems)
      } else {
        const parsed = parsePrintingAmount(amount)
        if (parsed === null || !finalDescription) throw new Error('Informe a descrição e um valor válido maior que zero.')
        numericAmount = parsed
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Confira os itens da venda.'); return
    }
    inFlight.current = true
    setSaving(true)
    try {
      const details = {
        ...transaction?.printingDetails,
        customerName: customer.trim(), paymentMethod: payment.trim(),
        ...(type === 'income' ? { quoteNumber: quote.trim() } : {}),
        ...(savedItems ? { saleVersion: 1 as const, paymentStatus: 'paid' as const, items: savedItems,
          descriptionIsCustom: Boolean(description.trim()) }
          : { productName: product.trim(), category: category.trim() }),
      }
      const saved = await onSave({
        ...transaction, id: transaction?.id || crypto.randomUUID(),
        createdAt: transaction?.createdAt || new Date().toISOString(),
        date, type, description: finalDescription, amount: numericAmount, activity: 'printing_3d',
        serverId: undefined, creditsDelta: undefined, printingDetails: details,
      })
      if (!saved) throw new Error('save_failed')
      onOpenChange(false)
    } catch {
      setError('Não foi possível salvar. Confira a conexão e tente novamente; o formulário foi mantido.')
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  return <Dialog open={open} onOpenChange={next => { if (!inFlight.current) onOpenChange(next) }}>
    <DialogContent className="sm:max-w-[780px] max-h-[92vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{transaction ? detailedSale ? 'Editar venda 3D' : 'Editar lançamento 3D' : type === 'income' ? 'Nova venda 3D' : 'Nova despesa 3D'}</DialogTitle>
        <DialogDescription>{type === 'income' ? 'Registre a venda após receber o pagamento do cliente.' : 'Registre uma despesa da impressão 3D.'}</DialogDescription>
      </DialogHeader>
      <form onSubmit={save} className="space-y-5">
        <fieldset disabled={saving} className="min-w-0 space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="printing-date">{type === 'income' ? 'Data do recebimento' : 'Data da despesa'}</Label>
              <Input id="printing-date" type="date" lang="pt-BR" value={date} onChange={event => setDate(event.target.value)} required /></div>
            <div className="space-y-2"><Label htmlFor="printing-type">Tipo</Label>
              <Select value={type} onValueChange={value => setType(value as 'income' | 'expense')} disabled={transaction?.printingDetails?.saleVersion === 1}>
                <SelectTrigger id="printing-type" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="income">Venda recebida</SelectItem><SelectItem value="expense">Saída / despesa</SelectItem></SelectContent>
              </Select></div>
          </div>
          {type === 'income' && <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="printing-customer">Cliente (opcional)</Label>
              <Input id="printing-customer" maxLength={150} value={customer} onChange={event => setCustomer(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="printing-quote">Número do orçamento (opcional)</Label>
              <Input id="printing-quote" maxLength={80} placeholder="Ex.: CT-20261129-001" value={quote} onChange={event => setQuote(event.target.value)} /></div>
          </div>}
          {invalidStoredItems && <p role="alert" className="text-sm text-destructive">Não foi possível ler os itens deste registro. O lançamento original foi preservado; confira os dados antes de alterar.</p>}
          {detailedSale ? <section className="space-y-3" aria-label="Itens da venda">
            <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Itens da venda</h3><span className="rounded-full bg-emerald-500/10 px-3 py-1 text-sm text-income">Venda paga</span></div>
            {items.map((item, index) => {
              const price = parseSaleUnitPrice(item.unitPrice)
              const quantity = /^\d+$/.test(item.quantity) ? Number(item.quantity) : 0
              const subtotal = price !== null && Number.isSafeInteger(quantity) && quantity > 0 ? Math.round(price * 100) * quantity / 100 : null
              return <fieldset key={item.id} className="min-w-0 space-y-3 rounded-xl border border-border bg-muted/15 p-4">
                <legend className="px-1 text-sm font-medium">Item {index + 1}</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2"><Label htmlFor={item.id + '-name'}>Peça / produto · item {index + 1}</Label>
                    <Input id={item.id + '-name'} maxLength={150} value={item.name} onChange={event => changeItem(item.id, 'name', event.target.value)} required /></div>
                  <div className="space-y-2"><Label htmlFor={item.id + '-category'}>Categoria · item {index + 1}</Label>
                    <CategorySelect id={item.id + '-category'} value={item.category} options={options.income} onChange={value => changeItem(item.id, 'category', value)} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                  <div className="space-y-2"><Label htmlFor={item.id + '-quantity'}>Quantidade · item {index + 1}</Label>
                    <Input id={item.id + '-quantity'} inputMode="numeric" pattern="[0-9]+" maxLength={7} value={item.quantity} onChange={event => changeItem(item.id, 'quantity', event.target.value)} required /></div>
                  <div className="space-y-2"><Label htmlFor={item.id + '-price'}>Valor unitário (R$) · item {index + 1}</Label>
                    <Input id={item.id + '-price'} inputMode="decimal" placeholder="0,00" value={item.unitPrice} onChange={event => changeItem(item.id, 'unitPrice', event.target.value)} required /></div>
                  <div className="space-y-2"><span className="text-sm font-medium">Subtotal</span><p className="pt-2 text-sm font-semibold">{subtotal === null ? '—' : formatCurrency(subtotal)}</p></div>
                  <div className="flex items-end justify-end"><Button type="button" size="icon" variant="ghost" disabled={items.length === 1} aria-label={'Remover item ' + (index + 1)}
                    onClick={() => setItems(previous => previous.filter(row => row.id !== item.id))}><Trash2 className="h-4 w-4" /></Button></div>
                </div>
              </fieldset>
            })}
            <Button type="button" variant="outline" disabled={items.length >= 50} onClick={() => setItems(previous => [...previous, blankItem()])}><Plus className="mr-1 h-4 w-4" />Adicionar item</Button>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-500/25 bg-violet-500/5 p-4">
              <div><p className="text-sm text-muted-foreground">Total recebido</p><p data-testid="sale-total" className="mt-1 text-2xl font-semibold text-violet-400">{total ? formatCurrency(total.total) : 'Preencha os itens'}</p></div>
              {total && <p className="text-sm text-muted-foreground">{total.quantity} {total.quantity === 1 ? 'peça' : 'peças'} · {items.length} {items.length === 1 ? 'item' : 'itens'}</p>}
            </div>
          </section> : <>
            {type === 'income' && !invalidStoredItems && <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-sm text-muted-foreground">Este lançamento anterior foi registrado sem quantidades e valores por peça. O valor e os dados originais foram mantidos.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => { const item = blankItem(product || description, category); item.quantity = ''; setItems([item]); setDetailed(true) }}>Detalhar itens desta venda</Button>
            </div>}
            <div className="grid gap-3 sm:grid-cols-2">
              {type === 'income' && <div className="space-y-2"><Label htmlFor="printing-product">Peça / produto (opcional)</Label>
                <Input id="printing-product" maxLength={150} value={product} onChange={event => setProduct(event.target.value)} /></div>}
              <div className="space-y-2"><Label htmlFor="printing-category">{type === 'expense' ? 'Categoria da despesa' : 'Categoria'} (opcional)</Label>
                <CategorySelect id="printing-category" value={category} options={options[type]} onChange={setCategory} /></div>
              <div className="space-y-2"><Label htmlFor="printing-amount">Valor (R$)</Label>
                <Input id="printing-amount" inputMode="decimal" placeholder="0,00" value={amount} onChange={event => setAmount(event.target.value)} required /></div>
            </div>
          </>}
          <div className="space-y-2"><Label htmlFor="printing-description">{detailedSale ? 'Descrição da venda (opcional)' : 'Descrição'}</Label>
            <Input id="printing-description" maxLength={500} placeholder={detailedSale ? automaticDescription : ''} value={description} onChange={event => setDescription(event.target.value)} required={!detailedSale} />
            {detailedSale && <p className="text-sm text-muted-foreground">Se deixar em branco, a descrição será montada com os itens.</p>}
          </div>
          <div className="space-y-2"><Label htmlFor="printing-payment">Pagamento</Label>
            <Input id="printing-payment" list="printing-payments" maxLength={100} value={payment} onChange={event => setPayment(event.target.value)} />
            <datalist id="printing-payments"><option value="Pix" /><option value="Dinheiro" /><option value="Cartão" /><option value="Transferência" /></datalist>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={saving || Boolean(invalidStoredItems)}>{saving ? 'Salvando…' : detailedSale ? 'Salvar venda paga' : type === 'expense' ? 'Salvar despesa' : 'Salvar lançamento 3D'}</Button>
          </div>
        </fieldset>
      </form>
    </DialogContent>
  </Dialog>
}
