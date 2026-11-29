'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { printingPreference } from '@/lib/printing'
import { printingCategoriesFromMetadata, validatePrintingCategories } from '@/lib/printing-sale'
import type { PrintingCategories } from '@/lib/types'

export function usePrintingFeature() {
  const supabase = useMemo(() => createClient(), [])
  const [isAdmin, setIsAdmin] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [ready, setReady] = useState(false)
  const [categories, setCategories] = useState<PrintingCategories>(() => printingCategoriesFromMetadata(undefined))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const identity = useRef<string | null>(null)

  useEffect(() => {
    let active = true
    let revision = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    async function load() {
      const request = ++revision
      try {
        const { data, error: authError } = await supabase.auth.getUser()
        if (!active || request !== revision) return
        if (authError) throw authError
        const user = data.user
        if (identity.current !== (user?.id ?? null)) {
          identity.current = user?.id ?? null
          setIsAdmin(false)
          setEnabled(false)
          setCategories(printingCategoriesFromMetadata(undefined))
        }
        if (!user) { setReady(true); return }
        const { data: administrator, error: roleError } = await supabase.rpc('is_admin')
        if (!active || request !== revision) return
        if (roleError) throw roleError
        setIsAdmin(administrator === true)
        setEnabled(administrator === true && printingPreference(user.user_metadata))
        setCategories(printingCategoriesFromMetadata(user.user_metadata))
        setReady(true)
      } catch {
        if (!active || request !== revision) return
        setIsAdmin(false)
        setEnabled(false)
          setCategories(printingCategoriesFromMetadata(undefined))
        setReady(true)
        setError('Não foi possível consultar a opção de impressão 3D. Atualize a página para tentar novamente.')
      }
    }
    void load()
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      // Keep Supabase requests outside the auth callback's lock.
      if (event === 'SIGNED_OUT') {
        revision++
        identity.current = null
        setIsAdmin(false)
        setEnabled(false)
          setCategories(printingCategoriesFromMetadata(undefined))
      } else {
        clearTimeout(timer)
        timer = setTimeout(() => { void load() }, 0)
      }
    })
    return () => { active = false; revision++; clearTimeout(timer); subscription.unsubscribe() }
  }, [supabase])

  async function savePreferences(patch: Record<string, unknown>): Promise<boolean> {
    if (!isAdmin || !ready || inFlight.current) return false
    const expectedIdentity = identity.current
    inFlight.current = true
    setSaving(true)
    setError('')
    try {
      const [{ data: auth, error: authError }, { data: administrator, error: roleError }] = await Promise.all([
        supabase.auth.getUser(), supabase.rpc('is_admin'),
      ])
      if (authError || roleError || !auth.user || auth.user.id !== expectedIdentity || administrator !== true) {
        throw new Error('permission')
      }
      // Preferences only: role and financial data remain controlled by the existing database policies.
      const { data, error: saveError } = await supabase.auth.updateUser({ data: patch })
      if (saveError || !data.user || identity.current !== expectedIdentity) throw saveError || new Error('save_failed')
      setEnabled(printingPreference(data.user.user_metadata))
      setCategories(printingCategoriesFromMetadata(data.user.user_metadata))
      return true
    } catch {
      setError('Não foi possível salvar a configuração. Seus lançamentos não foram alterados.')
      return false
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  async function setPrintingEnabled(next: boolean) {
    await savePreferences({ cashflow_printing_3d: next })
  }

  async function setPrintingCategories(next: PrintingCategories) {
    try {
      return await savePreferences({ cashflow_printing_categories: validatePrintingCategories(next) })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Confira as categorias.')
      return false
    }
  }

  return { isAdmin, enabled, ready, saving, error, categories, setPrintingEnabled, setPrintingCategories }
}
