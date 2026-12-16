const calendarDayInLima = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima' })
const shortDate = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeZone: 'America/Lima' })
const clockInLima = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

function paymentDate(value: string) {
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T12:00:00-05:00' : value)
}

export function toPaymentDay(value: string | null | undefined): string | null {
  if (!value) return null
  const date = paymentDate(value)
  return Number.isFinite(date.getTime()) ? calendarDayInLima.format(date) : null
}

export function toPaymentSecond(value: string | null | undefined): number | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(value)) return null
  const milliseconds = Date.parse(value)
  return Number.isFinite(milliseconds) ? Math.floor(milliseconds / 1000) : null
}

export function formatPaymentTime(second: number | null) {
  return second === null ? '' : clockInLima.format(second * 1000)
}

export function effectivePaymentDate(date: string | null, correctedDay: string | null | undefined) {
  if (!correctedDay) return date
  const time = formatPaymentTime(toPaymentSecond(date))
  return time ? correctedDay + 'T' + time + '-05:00' : correctedDay
}

export function formatPaymentDate(value: string | null | undefined, second = toPaymentSecond(value)) {
  const day = toPaymentDay(value)
  if (!day) return 'Sin fecha'
  const date = shortDate.format(paymentDate(day))
  const time = formatPaymentTime(second)
  return time ? date + ' · ' + time : date
}

export function formatPaymentDateForExport(day: string | null, second: number | null) {
  return day ? [day, formatPaymentTime(second)].filter(Boolean).join(' ') : ''
}
