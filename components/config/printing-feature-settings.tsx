'use client'

import { Box } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { PrintingCategoriesSettings } from './printing-categories-settings'
import type { PrintingCategories } from '@/lib/types'

interface Props {
  enabled: boolean
  saving: boolean
  error?: string
  onChange: (enabled: boolean) => void
  categories: PrintingCategories
  onSaveCategories: (categories: PrintingCategories) => Promise<boolean>
}

export function PrintingFeatureSettings({ enabled, saving, error, onChange, categories, onSaveCategories }: Props) {
  return <div className="space-y-4"><section className="rounded-xl border border-violet-500/25 bg-violet-500/[0.04] p-5">
    <div className="flex items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-violet-500/10 p-2 text-violet-400"><Box className="h-5 w-5" /></div>
        <div className="space-y-2">
          <Label htmlFor="printing-feature" className="text-base font-semibold">Impressão 3D</Label>
          <p id="printing-feature-description" className="max-w-xl text-sm text-muted-foreground">
            Ative os lançamentos e o resumo de impressão 3D neste perfil de administrador.
            Ao desativar, os lançamentos já registrados continuam no histórico e nos totais financeiros.
          </p>
          <p className="text-sm text-violet-400">{saving ? 'Salvando preferência…' : enabled ? 'Ativado neste perfil' : 'Desativado neste perfil'}</p>
        </div>
      </div>
      <Switch id="printing-feature" checked={enabled} disabled={saving}
        aria-describedby="printing-feature-description" onCheckedChange={onChange} />
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
  </section>
    {enabled && <PrintingCategoriesSettings categories={categories} saving={saving} onSave={onSaveCategories} />}
  </div>
}
