'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { printingPreference } from '@/lib/printing'

export function usePrintingFeature() {
  const supabase = useMemo(() => createClient(), [])
  const [isAdmin, setIsAdmin] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [ready, setReady] = useState(false)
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
        }
        if (!user) { setReady(true); return }
        const { data: administrator, error: roleError } = await supabase.rpc('is_admin')
        if (!active || request !== revision) return
        if (roleError) throw roleError
        setIsAdmin(administrator === true)
        setEnabled(administrator === true && printingPreference(user.user_metadata))
        setReady(true)
      } catch {
        if (!active || request !== revision) return
        setIsAdmin(false)
        setEnabled(false)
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
      } else {
        clearTimeout(timer)
        timer = setTimeout(() => { void load() }, 0)
      }
    })
    return () => { active = false; revision++; clearTimeout(timer); subscription.unsubscribe() }
  }, [supabase])

  async function setPrintingEnabled(next: boolean) {
    if (!isAdmin || !ready || inFlight.current) return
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
      // updateUser merges this preference with the account's existing metadata.
      // No financial table, role, or historical transaction is updated.
      const { data, error: saveError } = await supabase.auth.updateUser({
        data: { cashflow_printing_3d: next },
      })
      if (saveError || !data.user) throw saveError || new Error('save_failed')
      if (identity.current === expectedIdentity) setEnabled(next)
    } catch {
      setError('Não foi possível salvar a preferência. A configuração anterior foi mantida.')
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  return { isAdmin, enabled, ready, saving, error, setPrintingEnabled }
}
