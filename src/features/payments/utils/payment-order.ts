import type { MatrixData } from '../api/use-payments-matrix'
import { getParticipantHistory } from './participant-history'
import { toPaymentDay, toPaymentSecond } from './payment-date'

export type PaymentPriority = {
  completedOn: string | null
  completedSecond: number | null
  lastPaymentOn: string | null
  lastPaymentSecond: number | null
  usedHistoricalDate: boolean
  rank: number | null
}

type RankingData = Omit<MatrixData, 'paymentOrder'>
type Person = { id: string; nombre_completo: string }
type Contribution = { cents: number; second: number | null; historical: boolean }

export function comparePaymentPriority(a: Person, b: Person, order: Readonly<Record<string, PaymentPriority>>) {
  return (order[a.id]?.rank ?? Number.MAX_SAFE_INTEGER) - (order[b.id]?.rank ?? Number.MAX_SAFE_INTEGER)
    || a.nombre_completo.localeCompare(b.nombre_completo, 'es')
}

function byRecordedTime(contributions: Contribution[]) {
  const dateOnly = contributions.some((entry) => entry.second === null)
  const times = new Map<number | null, Contribution>()
  for (const entry of contributions) {
    const second = dateOnly ? null : entry.second
    const previous = times.get(second)
    times.set(second, {
      second,
      cents: (previous?.cents ?? 0) + entry.cents,
      historical: entry.historical || Boolean(previous?.historical),
    })
  }
  return [...times.values()].sort((a, b) => (a.second ?? 0) - (b.second ?? 0))
}

export function buildPaymentOrder(data: RankingData): Record<string, PaymentPriority> {
  const order: Record<string, PaymentPriority> = {}
  for (const profile of data.perfilesInscritos) {
    const history = getParticipantHistory(data, profile.id)
    const recorded = history.filter((entry) => !entry.ignored && entry.amount !== 0 && entry.kind !== 'refund')
    const dated = recorded.map((entry) => ({ ...entry, day: toPaymentDay(entry.date), second: toPaymentSecond(entry.date) }))
    const payments = dated.filter((entry) => entry.day && entry.amount > 0 && entry.kind !== 'benefit')
    const last = payments[0]
    const lastDayHasMissingTime = last && payments.some((entry) => entry.day === last.day && entry.second === null)
    const priority: PaymentPriority = {
      completedOn: null, completedSecond: null, lastPaymentOn: last?.day ?? null,
      lastPaymentSecond: lastDayHasMissingTime ? null : (last?.second ?? null), usedHistoricalDate: false, rank: null,
    }
    order[profile.id] = priority
    const balance = data.closingBalances[profile.id]
    if (!profile.activo || !profile.inscrito || !balance || balance.saldo_promocion > 0) continue

    const promotion = dated.filter((entry) => entry.kind !== 'extra')
    if (promotion.some((entry) => !entry.day)) continue
    const byDay = new Map<string, Contribution[]>()
    for (const entry of promotion) {
      if (!entry.day) continue
      const contribution = { cents: Math.round(Number(entry.amount) * 100), historical: Boolean(entry.historicalDate), second: entry.second }
      const day = byDay.get(entry.day)
      if (day) day.push(contribution)
      else byDay.set(entry.day, [contribution])
    }

    let paid = 0
    let usedHistoricalDate = false
    const goal = Math.round(Number(balance.meta_promocion) * 100)
    for (const [day, contributions] of [...byDay].sort(([a], [b]) => a.localeCompare(b))) {
      for (const entry of byRecordedTime(contributions)) {
        usedHistoricalDate ||= entry.historical
        paid += entry.cents
        if (paid < goal) {
          priority.completedOn = null
          priority.completedSecond = null
        } else if (!priority.completedOn) {
          priority.completedOn = day
          priority.completedSecond = entry.second
          priority.usedHistoricalDate = usedHistoricalDate
        }
      }
    }
    if (paid !== Math.round(Number(balance.abonado_promocion) * 100)) {
      priority.completedOn = null
      priority.completedSecond = null
    }
  }

  const completed = Object.values(order)
    .filter((entry): entry is PaymentPriority & { completedOn: string } => entry.completedOn !== null)
    .sort((a, b) => a.completedOn.localeCompare(b.completedOn) || (a.completedSecond ?? 0) - (b.completedSecond ?? 0))
  const dateOnlyDays = new Set(completed.filter((entry) => entry.completedSecond === null).map((entry) => entry.completedOn))
  let previous = ''
  let rank = 0
  completed.forEach((entry, index) => {
    const key = dateOnlyDays.has(entry.completedOn) ? entry.completedOn : entry.completedOn + '/' + entry.completedSecond
    if (key !== previous) rank = index + 1
    entry.rank = rank
    previous = key
  })
  return order
}
