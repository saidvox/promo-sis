import type { MatrixData } from '../api/use-payments-matrix'
import { effectivePaymentDate, toPaymentDay, toPaymentSecond } from './payment-date'

export type PaymentDateTarget = {
  type: 'inscripcion' | 'movimiento' | 'historico' | 'cierre' | 'extras'
  id: string
}

export type HistoryEntry = {
  id: string
  date: string | null
  concept: string
  kind: 'promotion' | 'extra' | 'benefit' | 'refund'
  historicalDate?: boolean
  note: string | null
  amount: number
  ignored?: boolean
  annulled?: boolean
  annulment?: { amount: number; recordedAt: string }
  voucher?: string | null
  inscription?: boolean
  dateTarget?: PaymentDateTarget
}

export function getParticipantHistory(data: Pick<MatrixData, 'inscripcionesDetailMap' | 'pagosMap' | 'paymentMovementsMap' | 'cuotasPorMes' | 'closingPayments' | 'extrasPayments' | 'refunds'>, profileId: string): HistoryEntry[] {
  const entries: HistoryEntry[] = []
  const inscription = data.inscripcionesDetailMap[profileId]
  if (inscription) entries.push({
    id: inscription.id, date: effectivePaymentDate(inscription.created_at, inscription.fecha_abono),
    concept: 'Inscripción', kind: 'promotion', note: inscription.metodo_pago,
    amount: inscription.monto, voucher: inscription.url_voucher, inscription: true,
    dateTarget: inscription.fecha_abono !== undefined && inscription.monto > 0
      ? { type: 'inscripcion', id: inscription.id } : undefined,
  })

  for (const [key, payment] of Object.entries(data.pagosMap)) {
    if (payment.perfil_id !== profileId) continue
    const movements = data.paymentMovementsMap[key] ?? []
    const quota = Object.values(data.cuotasPorMes).find((item) => item.id === payment.cuota_id)
    const note = quota?.mes_nombre ?? null
    const ignored = payment.estado === 'Rechazado'
    const historicalDate = effectivePaymentDate(payment.created_at, payment.fecha_abono)
    const historicalTarget: PaymentDateTarget | undefined = !ignored && payment.fecha_abono !== undefined && payment.monto_pagado > 0
      ? { type: 'historico', id: payment.id } : undefined
    let hasHistoricalEditor = false
    for (const movement of movements) {
      let dateTarget: PaymentDateTarget | undefined
      if (!ignored && movement.origen === 'manual' && movement.monto > 0 && movement.pago_id === payment.id) {
        if (movement.es_ajuste_historico) {
          if (!hasHistoricalEditor) dateTarget = historicalTarget
          hasHistoricalEditor ||= Boolean(dateTarget)
        } else if (movement.fecha_abono !== undefined) {
          dateTarget = { type: 'movimiento', id: movement.id }
        }
      }
      entries.push({
        id: movement.id,
        date: movement.es_ajuste_historico
          ? (movement.origen === 'manual' ? historicalDate : payment.created_at)
          : effectivePaymentDate(movement.created_at, movement.fecha_abono),
        kind: movement.origen === 'beneficio_actividad' ? 'benefit' : 'promotion',
        historicalDate: movement.es_ajuste_historico,
        concept: movement.origen === 'beneficio_actividad' ? 'Beneficio de actividad' : 'Abono de promoción',
        note: movement.actividades?.nombre ?? movement.nota ?? note,
        amount: movement.monto, voucher: movement.voucher_path, ignored, dateTarget,
      })
    }
    const remainder = Math.round((payment.monto_pagado - movements.reduce((sum, item) => sum + Number(item.monto), 0)) * 100) / 100
    if (remainder !== 0 || (movements.length === 0 && payment.url_voucher)) entries.push({
      id: payment.id, date: historicalDate, concept: 'Abono histórico', kind: 'promotion', historicalDate: true, note,
      amount: remainder, voucher: payment.url_voucher, ignored,
      dateTarget: remainder > 0 && !hasHistoricalEditor ? historicalTarget : undefined,
    })
  }

  const closingById = new Map<string, MatrixData['closingPayments'][number]>()
  const activeExtras = new Map(data.extrasPayments
    .filter((entry) => entry.perfil_id === profileId && !entry.anulado)
    .map((entry) => [entry.id, Number(entry.monto)]))
  for (const payment of data.closingPayments) if (payment.perfil_id === profileId) {
    closingById.set(payment.id, payment)
    entries.push({
      id: payment.id, date: payment.fecha_abono ?? payment.fecha, concept: 'Abono de promoción',
      kind: 'promotion', note: payment.referencia, amount: payment.monto,
      voucher: payment.voucher_path, ignored: payment.anulado, annulled: payment.anulado,
      annulment: payment.anulado === false ? {
        amount: Number(payment.monto) + (activeExtras.get(payment.id) ?? 0), recordedAt: payment.created_at,
      } : undefined,
      dateTarget: !payment.anulado && payment.fecha_abono !== undefined ? { type: 'cierre', id: payment.id } : undefined,
    })
  }

  for (const payment of data.extrasPayments) if (payment.perfil_id === profileId) {
    const closing = closingById.get(payment.id)
    entries.push({
      id: payment.id,
      date: closing ? closing.fecha_abono ?? closing.fecha : effectivePaymentDate(payment.created_at, payment.fecha_abono),
      concept: 'Pago de extras', kind: 'extra',
      note: [payment.metodo, payment.referencia].filter(Boolean).join(' · '),
      amount: payment.monto, ignored: payment.anulado, annulled: payment.anulado,
      annulment: !payment.anulado && !closing ? { amount: payment.monto, recordedAt: payment.created_at } : undefined,
      voucher: payment.voucher_path ?? closing?.voucher_path,
      dateTarget: !payment.anulado && !closing && payment.fecha_abono !== undefined
        ? { type: 'extras', id: payment.id } : undefined,
    })
  }

  for (const refund of data.refunds) if (refund.perfil_id === profileId) {
    entries.push({
      id: refund.id, date: refund.fecha, concept: 'Devolución', kind: 'refund',
      note: refund.referencia, amount: -Number(refund.monto),
    })
  }

  return entries.sort((a, b) => (toPaymentDay(b.date) ?? '').localeCompare(toPaymentDay(a.date) ?? '')
    || (toPaymentSecond(b.date) ?? 0) - (toPaymentSecond(a.date) ?? 0))
}
