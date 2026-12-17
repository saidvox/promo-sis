import type { MatrixData } from '../api/use-payments-matrix'
import { getParticipantHistory } from './participant-history'
import { formatPaymentDateForExport, toPaymentDay, toPaymentSecond } from './payment-date'
import { getParticipantTotals } from './participant-totals'

const MONEY = '"S/ "#,##0.00'

export async function exportPaymentsExcel(data: MatrixData) {
  const excel = await import('exceljs')
  const Workbook = excel.Workbook ?? excel.default.Workbook
  const workbook = new Workbook()
  const summary = workbook.addWorksheet('Cierre de promoción', { views: [{ state: 'frozen', ySplit: 1 }] })
  const history = workbook.addWorksheet('Historial de pagos', { views: [{ state: 'frozen', ySplit: 1 }] })
  summary.columns = [
    { header: 'Participante', width: 38 },
    { header: 'Código', width: 16 },
    { header: 'Meta de promoción', width: 21 },
    { header: 'Promoción cubierta', width: 21 },
    { header: 'Costo extras', width: 16 },
    { header: 'Abono directo extras', width: 22 },
    { header: 'Excedente aplicado', width: 21 },
    { header: 'Total abonado', width: 17 },
    { header: 'Pendiente promoción', width: 22 },
    { header: 'Pendiente extras', width: 18 },
    { header: 'Por devolver', width: 16 },
    { header: 'Devuelto', width: 16 },
    { header: 'Prioridad para mesas', width: 22 },
    { header: 'Completó promoción (Perú)', width: 28 },
    { header: 'Último abono (Perú)', width: 23 },
  ]
  history.columns = [
    { header: 'Participante', width: 38 },
    { header: 'Código', width: 16 },
    { header: 'Fecha y hora (Perú)', width: 23 },
    { header: 'Concepto', width: 24 },
    { header: 'Referencia', width: 44 },
    { header: 'Importe', width: 16 },
    { header: 'Estado', width: 14 },
  ]

  const rows = data.perfilesInscritos.filter((profile) => profile.activo)
    .map((profile) => ({ profile, totals: getParticipantTotals(data, profile.id) }))
    .sort((a, b) => b.totals.totalPaid - a.totals.totalPaid || a.profile.nombre_completo.localeCompare(b.profile.nombre_completo, 'es'))
  for (const { profile, totals } of rows) {
    const priority = data.paymentOrder[profile.id]
    summary.addRow([
      profile.nombre_completo, profile.codigo_u, totals.promotionExpected, totals.promotionPaid,
      totals.extrasExpected, totals.extrasDirect, totals.extrasApplied, totals.totalPaid,
      totals.promotionDebt, totals.extrasDebt, totals.refundable, totals.refunded,
      priority.rank, formatPaymentDateForExport(priority.completedOn, priority.completedSecond),
      formatPaymentDateForExport(priority.lastPaymentOn, priority.lastPaymentSecond),
    ])
    for (const entry of getParticipantHistory(data, profile.id)) {
      history.addRow([
        profile.nombre_completo, profile.codigo_u, formatPaymentDateForExport(toPaymentDay(entry.date), toPaymentSecond(entry.date)),
        entry.concept, entry.note, entry.amount, entry.annulled ? 'Anulado' : entry.ignored ? 'Sin efecto' : 'Registrado',
      ])
    }
  }

  for (let column = 3; column <= 12; column++) summary.getColumn(column).numFmt = MONEY
  history.getColumn(6).numFmt = MONEY
  for (const sheet of [summary, history]) {
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } }
    sheet.getRow(1).height = 22
    sheet.autoFilter = { from: 'A1', to: { row: sheet.rowCount, column: sheet.columnCount } }
  }

  const buffer = await workbook.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'cierre-pagos-promo-sis.xlsx'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
