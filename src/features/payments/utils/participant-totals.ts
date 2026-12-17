import type { MatrixData } from '../api/use-payments-matrix'

export const PROMOTION_GOAL = 1450

const money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })
export const formatMoney = (amount: number) => money.format(amount)

export function getParticipantTotals(data: MatrixData, profileId: string) {
  const balance = data.closingBalances[profileId]
  const promotionExpected = Number(balance?.meta_promocion ?? PROMOTION_GOAL)
  const promotionPaid = Math.min(promotionExpected, Number(balance?.abonado_promocion ?? 0))
  const promotionDebt = Number(balance?.saldo_promocion ?? promotionExpected)
  const extrasExpected = Number(balance?.costo_extras ?? 0)
  const extrasDirect = Number(balance?.abono_directo_extras ?? 0)
  const extrasApplied = Number(balance?.aplicado_extras ?? 0)
  const extrasPaid = Math.min(extrasExpected, extrasDirect + extrasApplied)
  const extrasDebt = Number(balance?.saldo_extras ?? 0)
  return {
    promotionExpected,
    promotionPaid,
    promotionDebt,
    extrasExpected,
    extrasDirect,
    extrasApplied,
    extrasPaid,
    extrasDebt,
    extrasAssignable: Number(balance?.maximo_asignable ?? 0),
    extrasAssigned: Number(balance?.asignado_extras ?? 0),
    refundable: Number(balance?.por_devolver ?? 0),
    totalExpected: promotionExpected + extrasExpected,
    totalPaid: Math.round((promotionPaid + extrasPaid) * 100) / 100,
    totalDebt: Math.round((promotionDebt + extrasDebt) * 100) / 100,
  }
}
