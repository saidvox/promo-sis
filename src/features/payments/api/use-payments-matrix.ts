import useSWR from 'swr'
import { buildPaymentOrder, type PaymentPriority } from '../utils/payment-order'
import { balancesFromExistingPayments, fetchClosingSnapshot, fetchExistingExtraCosts, fetchPromotionRefunds } from './closing-balances'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/types/database.types'
import type { MesaAbono } from '@/types/mesas.types'
import type { PromotionClosingBalance, PromotionClosingPayment, PromotionRefund } from '@/types/promotion-closing.types'

type PerfilRow = Pick<Database['public']['Tables']['perfiles']['Row'], 'id' | 'nombre_completo' | 'dni' | 'rol' | 'codigo_u' | 'activo'> & { inscrito?: boolean }
type CuotaRow = Pick<Database['public']['Tables']['config_cuotas']['Row'], 'id' | 'mes_nombre' | 'monto' | 'fecha_vencimiento'>
type PagoRow = Database['public']['Tables']['pagos']['Row']
export type InscripcionLiteRow = Pick<
  Database['public']['Tables']['inscripciones']['Row'],
  'id' | 'perfil_id' | 'monto' | 'metodo_pago' | 'url_voucher' | 'created_at' | 'fecha_abono'
>

export type PaymentMovement = Database['public']['Tables']['pago_movimientos']['Row'] & {
  actividades?: { nombre: string } | null
}

export type MatrixData = {
  perfilesInscritos: PerfilRow[]
  // js-index-maps: Mapa para verificar rápidamente si el mes tiene una cuota configurada.
  cuotasPorMes: Record<string, CuotaRow> 
  // js-index-maps: Hash Map O(1) cruzando perfilId-cuotaId
  pagosMap: Record<string, PagoRow> 
  paymentMovementsMap: Record<string, PaymentMovement[]>
  inscripcionesDetailMap: Record<string, InscripcionLiteRow>
  closingBalances: Record<string, PromotionClosingBalance>
  closingPayments: PromotionClosingPayment[]
  closingReady: boolean
  paymentOrder: Record<string, PaymentPriority>
  extrasPayments: MesaAbono[]
  refunds: Omit<PromotionRefund, 'created_at'>[]
  extraSeats: Record<string, { extras_usados: number } | undefined>
}

function buildQuotasMap(quotas: CuotaRow[]) {
  const quotasMap: Record<string, CuotaRow> = {}
  for (const quota of quotas) {
    if (quota.mes_nombre) quotasMap[quota.mes_nombre] = quota
  }
  return quotasMap
}

function buildPaymentsMap(payments: PagoRow[]) {
  const paymentsMap: Record<string, PagoRow> = {}
  for (const payment of payments) {
    if (payment.perfil_id && payment.cuota_id) {
      paymentsMap[`${payment.perfil_id}-${payment.cuota_id}`] = payment
    }
  }
  return paymentsMap
}

function buildMovementsMap(movements: PaymentMovement[]) {
  const movementsMap: Record<string, PaymentMovement[]> = {}
  for (const movement of movements) {
    if (movement.perfil_id && movement.cuota_id) {
      const key = `${movement.perfil_id}-${movement.cuota_id}`
      movementsMap[key] = [...(movementsMap[key] ?? []), movement]
    }
  }
  return movementsMap
}

function buildEnrollmentDetails(enrollments: InscripcionLiteRow[]) {
  const enrollmentDetails: Record<string, InscripcionLiteRow> = {}
  for (const enrollment of enrollments) {
    if (enrollment.perfil_id) {
      enrollmentDetails[enrollment.perfil_id] = enrollment
    }
  }
  return enrollmentDetails
}

/**
 * Hook para traer la Sábana de Pagos en bulk.
 * Cumple Vercel Best Practices: 
 * 1. async-parallel mediante Promise.all
 * 2. js-index-maps generando un mapa de O(1) en cliente para la Matriz.
 */
export const usePaymentsMatrix = (refreshInterval = 0) => {
  const fetcher = async (): Promise<MatrixData> => {
    const [perfilesResult, inscripcionesResult, cuotasResult, pagosResult, movementsResult, closing, extrasPayments, refunds, extraSeats] = await Promise.all([
      supabase
        .from('perfiles')
        .select('id, nombre_completo, dni, rol, codigo_u, activo')
        .eq('es_participante', true)
        .order('nombre_completo', { ascending: true }),
        
      supabase
        .from('inscripciones')
        .select('*'),
        
      supabase
        .from('config_cuotas')
        .select('id, mes_nombre, monto, fecha_vencimiento'),

      supabase
        .from('pagos')
        .select('*'),

      supabase
        .from('pago_movimientos')
        .select('*, actividades(nombre)')
        .order('created_at', { ascending: true }),
      fetchClosingSnapshot(),
      supabase.from('mesa_abonos').select('*').order('created_at', { ascending: false }),
      fetchPromotionRefunds(),
      fetchExistingExtraCosts(),
    ])

    if (perfilesResult.error) throw perfilesResult.error
    if (inscripcionesResult.error) throw inscripcionesResult.error
    if (cuotasResult.error) throw cuotasResult.error
    if (pagosResult.error) throw pagosResult.error
    if (movementsResult.error) throw movementsResult.error
    if (extrasPayments.error) throw extrasPayments.error

    // Incluye participantes pendientes de inscripción para que puedan registrar su pago.
    const perfilesInscritos = perfilesResult.data as PerfilRow[]

    const inscripciones = (inscripcionesResult.data ?? []) as InscripcionLiteRow[]
    const cuotasArray = cuotasResult.data as CuotaRow[]
    const pagosArray = pagosResult.data as PagoRow[]
    const movementsArray = (movementsResult.data ?? []) as PaymentMovement[]

    const cuotasPorMes = buildQuotasMap(cuotasArray)
    const pagosMap = buildPaymentsMap(pagosArray)
    const paymentMovementsMap = buildMovementsMap(movementsArray)
    const inscripcionesDetailMap =
      buildEnrollmentDetails(inscripciones)

    const balances = closing?.balances ?? balancesFromExistingPayments(perfilesInscritos, [
      ...inscripciones.map(({ perfil_id, monto }) => ({ perfil_id, amount: monto })),
      ...pagosArray.filter((payment) => payment.estado !== 'Rechazado')
        .map(({ perfil_id, monto_pagado }) => ({ perfil_id, amount: monto_pagado })),
    ], extraSeats)
    const closingBalances = Object.fromEntries(balances.map((balance) => [balance.perfil_id, balance]))
    const matrix = {
      perfilesInscritos: perfilesInscritos.map((profile) => ({ ...profile, inscrito: Boolean(inscripcionesDetailMap[profile.id]) })),
      cuotasPorMes,
      pagosMap,
      paymentMovementsMap,
      inscripcionesDetailMap,
      closingBalances,
      closingPayments: closing?.payments ?? [],
      closingReady: closing !== null,
      extrasPayments: extrasPayments.data,
      refunds,
      extraSeats: Object.fromEntries(extraSeats.map((row) => [row.perfil_id, row])),
    }
    return { ...matrix, paymentOrder: buildPaymentOrder(matrix) }
  }

  const { data, error, isLoading, mutate } = useSWR<MatrixData, Error>(
    'api/payments-matrix',
    fetcher,
    { refreshInterval, ...(refreshInterval > 0 && { revalidateOnFocus: true, revalidateIfStale: true }) }
  )

  return { data, error, isLoading, mutate }
}
