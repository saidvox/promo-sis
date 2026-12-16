import type { MatrixData } from '../api/use-payments-matrix'
import { toPaymentDay, toPaymentSecond } from './payment-date'

export type HistoryEntry = {
  id: string
  date: string | null
  concept: string
  kind: 'promotion' | 'extra' | 'benefit'
  historicalDate?: boolean
  note: string | null
  amount: number
  ignored?: boolean
  voucher?: string | null
  inscription?: boolean
}

export function getParticipantHistory(data: Pick<MatrixData, 'inscripcionesDetailMap' | 'pagosMap' | 'paymentMovementsMap' | 'cuotasPorMes' | 'closingPayments' | 'extrasPayments'>, profileId: string): HistoryEntry[] {
  const entries: HistoryEntry[] = []
  const inscription = data.inscripcionesDetailMap[profileId]
  if (inscription) entries.push({
    id: inscription.id, date: inscription.created_at, concept: 'Inscripción', kind: 'promotion', note: inscription.metodo_pago,
    amount: inscription.monto, voucher: inscription.url_voucher, inscription: true,
  })

  for (const [key, payment] of Object.entries(data.pagosMap)) {
    if (payment.perfil_id !== profileId) continue
    const movements = data.paymentMovementsMap[key] ?? []
    const quota = Object.values(data.cuotasPorMes).find((item) => item.id === payment.cuota_id)
    const note = quota?.mes_nombre ?? null
    const ignored = payment.estado === 'Rechazado'
    for (const movement of movements) {
      entries.push({
        id: movement.id, date: movement.es_ajuste_historico ? payment.created_at : movement.created_at,
        kind: movement.origen === 'beneficio_actividad' ? 'benefit' : 'promotion',
        historicalDate: movement.es_ajuste_historico,
        concept: movement.origen === 'beneficio_actividad' ? 'Beneficio de actividad' : 'Abono de promoción',
        note: movement.actividades?.nombre ?? movement.nota ?? note,
        amount: movement.monto, voucher: movement.voucher_path, ignored,
      })
    }
    const remainder = Math.round((payment.monto_pagado - movements.reduce((sum, item) => sum + Number(item.monto), 0)) * 100) / 100
    if (remainder !== 0 || (movements.length === 0 && payment.url_voucher)) entries.push({
      id: payment.id, date: payment.created_at, concept: 'Abono histórico', kind: 'promotion', historicalDate: true, note,
      amount: remainder, voucher: payment.url_voucher, ignored,
    })
  }

  const closingById = new Map<string, MatrixData['closingPayments'][number]>()
  for (const payment of data.closingPayments) if (payment.perfil_id === profileId) {
    closingById.set(payment.id, payment)
    entries.push({
      id: payment.id, date: payment.fecha, concept: 'Abono de promoción', kind: 'promotion', note: payment.referencia, amount: payment.monto,
      voucher: payment.voucher_path,
    })
  }

  for (const payment of data.extrasPayments) if (payment.perfil_id === profileId) entries.push({
    id: payment.id, date: closingById.get(payment.id)?.fecha ?? payment.created_at, concept: 'Pago de extras', kind: 'extra',
    note: [payment.metodo, payment.referencia].filter(Boolean).join(' · '),
    amount: payment.monto, ignored: payment.anulado, voucher: payment.voucher_path ?? closingById.get(payment.id)?.voucher_path,
  })

  return entries.sort((a, b) => (toPaymentDay(b.date) ?? '').localeCompare(toPaymentDay(a.date) ?? '')
    || (toPaymentSecond(b.date) ?? 0) - (toPaymentSecond(a.date) ?? 0))
}
