import { supabase } from '@/lib/supabase/client'
import type { PromotionClosingBalance, PromotionClosingPayment, PromotionRefund } from '@/types/promotion-closing.types'
import { PROMOTION_GOAL } from '../utils/participant-totals'

export async function fetchClosingSnapshot() {
  const { data: balances, error } = await supabase.from('promocion_saldos_cierre').select('*')
  if (error) {
    if (error.code === 'PGRST205' || error.code === '42P01') return null
    throw error
  }

  const payments: PromotionClosingPayment[] = []
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    const { data, error: paymentError } = await supabase
      .from('promocion_abonos_cierre').select('*').order('id').range(offset, offset + pageSize - 1)
    if (paymentError) throw paymentError
    payments.push(...data)
    if (data.length < pageSize) return { balances, payments }
  }
}

export async function fetchPromotionRefunds() {
  const refunds: Omit<PromotionRefund, 'created_at'>[] = []
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from('promocion_devoluciones')
      .select('id, perfil_id, monto, fecha, referencia').order('id').range(offset, offset + pageSize - 1)
    if (error) {
      if (offset === 0 && (error.code === 'PGRST205' || error.code === '42P01')) return refunds
      throw error
    }
    refunds.push(...data)
    if (data.length < pageSize) return refunds
  }
}

export async function fetchExistingExtraCosts() {
  const { data, error } = await supabase.from('mesas_resumen').select('perfil_id, costo_extras, abonado_extras, extras_usados')
  if (error) throw error
  return data
}

type Charge = { perfil_id: string; costo_extras: number; abonado_extras: number }
type Payment = { perfil_id: string | null; amount: number }

export function balancesFromExistingPayments(
  profiles: { id: string; activo: boolean }[],
  payments: Payment[],
  extras: Charge[],
): PromotionClosingBalance[] {
  const paidByProfile = new Map<string, number>()
  for (const { perfil_id, amount } of payments) {
    if (perfil_id) paidByProfile.set(perfil_id, (paidByProfile.get(perfil_id) ?? 0) + Math.round(Number(amount) * 100))
  }
  const extraByProfile = new Map(extras.map((row) => [row.perfil_id, row]))
  return profiles.map(({ id, activo }) => {
    const promotion = (paidByProfile.get(id) ?? 0) / 100
    const extra = extraByProfile.get(id)
    const cost = Number(extra?.costo_extras ?? 0)
    const paid = Number(extra?.abonado_extras ?? 0)
    const debt = Math.max(0, Math.round((cost - paid) * 100) / 100)
    const surplus = Math.max(0, Math.round((promotion - PROMOTION_GOAL) * 100) / 100)
    return {
      perfil_id: id, activo, meta_promocion: PROMOTION_GOAL, abonado_promocion: promotion,
      costo_extras: cost, abono_directo_extras: paid, asignado_extras: 0, excedente: surplus,
      saldo_promocion: Math.max(0, Math.round((PROMOTION_GOAL - promotion) * 100) / 100),
      maximo_asignable: Math.min(surplus, debt), aplicado_extras: 0,
      total_abonado: Math.round((promotion + paid) * 100) / 100,
      saldo_extras: debt, por_devolver: surplus,
    }
  })
}
