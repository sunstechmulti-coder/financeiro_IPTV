'use client'

import { useEffect, useState } from 'react'
import { Plus, Save, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { validatePrintingCategories } from '@/lib/printing-sale'
import type { PrintingCategories } from '@/lib/types'

interface Props {
  categories: PrintingCategories
  saving: boolean
  onSave: (categories: PrintingCategories) => Promise<boolean>
}

const copy = (value: PrintingCategories) => ({ income: [...value.income], expense: [...value.expense] })

export function PrintingCategoriesSettings({ categories, saving, onSave }: Props) {
  const [draft, setDraft] = useState(() => copy(categories))
  const [dirty, setDirty] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const savedKey = JSON.stringify(categories)

  useEffect(() => {
    if (!dirty) setDraft(copy(JSON.parse(savedKey)))
  }, [savedKey, dirty])

  function change(group: keyof PrintingCategories, index: number, name?: string) {
    setDraft(previous => ({ ...previous,
      [group]: name === undefined ? previous[group].filter((_, position) => position !== index)
        : previous[group].map((value, position) => position === index ? name : value) }))
    setDirty(true)
    setMessage('')
    setError('')
  }

  async function save() {
    setError('')
    setMessage('')
    try {
      const validated = validatePrintingCategories(draft)
      if (!await onSave(validated)) { setError('Não foi possível salvar. Suas alterações continuam neste formulário.'); return }
      setDraft(copy(validated))
      setDirty(false)
      setMessage('Categorias salvas neste perfil.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Confira as categorias.')
    }
  }

  return <section className="rounded-xl border border-border bg-card p-5" aria-label="Categorias de impressão 3D">
    <h3 className="font-semibold">Categorias de impressão 3D</h3>
    <p className="mt-2 text-sm text-muted-foreground">Escolha as categorias disponíveis para suas peças e despesas. Renomear ou remover uma opção mantém a categoria original das vendas já salvas.</p>
    <fieldset disabled={saving} className="mt-5 grid gap-6 lg:grid-cols-2">
      {(['income', 'expense'] as const).map(group => <div key={group} className="space-y-3">
        <h4 className="text-sm font-semibold">{group === 'income' ? 'Categorias das peças / vendas' : 'Categorias das despesas'}</h4>
        {draft[group].map((name, index) => <div key={index} className="flex items-center gap-2">
          <Label htmlFor={group + '-category-' + index} className="sr-only">{group === 'income' ? 'Categoria de venda' : 'Categoria de despesa'} {index + 1}</Label>
          <Input id={group + '-category-' + index} maxLength={60} value={name} onChange={event => change(group, index, event.target.value)} />
          <Button type="button" size="icon" variant="ghost" aria-label={'Remover categoria ' + (name || index + 1)}
            onClick={() => change(group, index)}><Trash2 className="h-4 w-4" /></Button>
        </div>)}
        <Button type="button" variant="outline" size="sm" disabled={draft[group].length >= 25}
          onClick={() => { setDraft(previous => ({ ...previous, [group]: [...previous[group], ''] })); setDirty(true); setMessage('') }}>
          <Plus className="mr-1 h-4 w-4" />{group === 'income' ? 'Adicionar categoria de venda' : 'Adicionar categoria de despesa'}
        </Button>
      </div>)}
    </fieldset>
    {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
    {message && <p role="status" className="mt-4 text-sm text-income">{message}</p>}
    <div className="mt-5 flex flex-wrap justify-end gap-2">
      <Button type="button" variant="outline" disabled={saving || !dirty}
        onClick={() => { setDraft(copy(categories)); setDirty(false); setError(''); setMessage('') }}>Descartar alterações</Button>
      <Button type="button" disabled={saving || !dirty} onClick={save}><Save className="mr-1 h-4 w-4" />{saving ? 'Salvando…' : 'Salvar categorias'}</Button>
    </div>
  </section>
}
