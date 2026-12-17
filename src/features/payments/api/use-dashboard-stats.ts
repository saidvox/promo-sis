import useSWR from 'swr'
import { supabase } from '@/lib/supabase/client'
import { balancesFromExistingPayments, fetchClosingSnapshot, fetchExistingExtraCosts } from './closing-balances'

export type DashboardStats = {
  totalIncome: number
  totalExpenses: number
  balance: number
  pendingStudentsCount: number
  totalInscripciones: number
  activeParticipants: number
  promotionTarget: number
  extrasTarget: number
  goalCovered: number
  goalPending: number
}

async function fetchDashboardStats(): Promise<DashboardStats> {
  const [payments, enrollments, activities, expenses, benefits, extras, closing] = await Promise.all([
    supabase.from('pagos').select('perfil_id, monto_pagado').or('estado.neq.Rechazado,estado.is.null'),
    supabase.from('inscripciones').select('perfil_id, monto'),
    supabase.from('actividades').select('total_promocion, total_beneficio, monto_recaudado'),
    supabase.from('abonos_egresos').select('monto_abono'),
    supabase.from('pago_movimientos').select('monto').eq('origen', 'beneficio_actividad'),
    supabase.from('mesa_abonos').select('monto').eq('anulado', false),
    fetchClosingSnapshot(),
  ])

  for (const result of [payments, enrollments, activities, expenses, benefits, extras]) {
    if (result.error) throw result.error
  }

  const totalPagos = (payments.data ?? []).reduce((sum, row) => sum + row.monto_pagado, 0)
  const totalInscripciones = (enrollments.data ?? []).reduce((sum, row) => sum + row.monto, 0)
  const activityPromotion = (activities.data ?? []).reduce((sum, row) => sum + Number(row.total_promocion ?? row.monto_recaudado ?? 0), 0)
  const activityBenefit = (activities.data ?? []).reduce((sum, row) => sum + Number(row.total_beneficio ?? 0), 0)
  const appliedBenefit = (benefits.data ?? []).reduce((sum, row) => sum + Number(row.monto), 0)
  const totalExtras = (extras.data ?? []).reduce((sum, row) => sum + Number(row.monto), 0)
  const totalClosing = closing?.payments.reduce((sum, row) => sum + (row.anulado ? 0 : Number(row.monto)), 0) ?? 0
  const totalIncome = totalPagos + totalInscripciones + activityPromotion
    + Math.max(0, activityBenefit - appliedBenefit) + totalExtras + totalClosing
  const totalExpenses = (expenses.data ?? []).reduce((sum, row) => sum + row.monto_abono, 0)
  let balances = closing?.balances
  if (!balances) {
    const [profiles, costs] = await Promise.all([
      supabase.from('perfiles').select('id, activo').eq('es_participante', true).eq('activo', true),
      fetchExistingExtraCosts(),
    ])
    if (profiles.error) throw profiles.error
    balances = balancesFromExistingPayments(profiles.data, [
      ...(enrollments.data ?? []).map(({ perfil_id, monto }) => ({ perfil_id, amount: monto })),
      ...(payments.data ?? []).map(({ perfil_id, monto_pagado }) => ({ perfil_id, amount: monto_pagado })),
    ], costs)
  }
  const active = balances.filter((row) => row.activo)
  const pendingStudentsCount = active.filter((row) => row.saldo_promocion > 0 || row.saldo_extras > 0).length
  const promotionCents = active.reduce((sum, row) => sum + Math.round(row.meta_promocion * 100), 0)
  const extrasCents = active.reduce((sum, row) => sum + Math.round(row.costo_extras * 100), 0)
  const pendingCents = active.reduce((sum, row) => sum + Math.round(row.saldo_promocion * 100) + Math.round(row.saldo_extras * 100), 0)
  return {
    totalIncome, totalExpenses, balance: totalIncome - totalExpenses,
    pendingStudentsCount, totalInscripciones,
    activeParticipants: active.length, promotionTarget: promotionCents / 100, extrasTarget: extrasCents / 100,
    goalPending: pendingCents / 100, goalCovered: (promotionCents + extrasCents - pendingCents) / 100,
  }
}

export function useDashboardStats() {
  return useSWR<DashboardStats, Error>('api/dashboard-stats', fetchDashboardStats, { revalidateOnFocus: true, refreshInterval: 60_000 })
}
