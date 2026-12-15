import { useRef, useState } from 'react'
import { BanknoteIcon, HistoryIcon, ImageIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useIsMobile } from '@/hooks/use-mobile'
import { useModulePermissions } from '@/hooks/use-permissions'
import { supabase } from '@/lib/supabase/client'
import { discardRejectedVoucher, getMesaVoucherUrl, uploadPaymentVoucher, validateMesaVoucher, VOUCHER_TYPES } from '@/features/mesas/api/mesa-vouchers'
import { refreshMesas } from '@/features/mesas/api/use-mesas'
import { openInscriptionVoucher } from '../utils/inscription-vouchers'
import type { MatrixData } from '../api/use-payments-matrix'
import { formatMoney, type getParticipantTotals } from '../utils/participant-totals'
import { getParticipantHistory, type HistoryEntry } from '../utils/participant-history'
import { formatPaymentDate } from '../utils/payment-date'
import { ApplyExtrasCredit } from './apply-extras-credit'

type Row = { profile: MatrixData['perfilesInscritos'][number]; totals: ReturnType<typeof getParticipantTotals> }
const todayInLima = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima' })

export function ParticipantPaymentsDrawer({ selected, data, onClose }: {
  selected?: Row
  data: MatrixData
  onClose: () => void
}) {
  const mobile = useIsMobile()
  return <Drawer open={Boolean(selected)} onOpenChange={(open) => { if (!open) onClose() }}
    showSwipeHandle={mobile} swipeDirection={mobile ? 'down' : 'right'}>
    <DrawerContent className="data-[swipe-axis=x]:sm:[--drawer-content-width:33rem] data-[swipe-axis=y]:[--drawer-content-max-height:92dvh] motion-reduce:transition-none">
      <DrawerHeader className="relative border-b p-5 pr-12 text-left">
        <DrawerTitle>{selected?.profile.nombre_completo ?? 'Detalle de pagos'}</DrawerTitle>
        <DrawerDescription>{selected?.profile.codigo_u || 'Historial y saldo de promoción'}</DrawerDescription>
        <DrawerClose render={<Button variant="ghost" size="icon-sm" className="absolute top-4 right-4" aria-label="Cerrar detalle de pagos" />}><XIcon /></DrawerClose>
      </DrawerHeader>
      {selected && <ParticipantDetails key={selected.profile.id} selected={selected} data={data} />}
    </DrawerContent>
  </Drawer>
}

function ParticipantDetails({ selected: { profile, totals }, data }: { selected: Row; data: MatrixData }) {
  const [showPayment, setShowPayment] = useState(false)
  const [showCredit, setShowCredit] = useState(false)
  const { canCreate, canEdit } = useModulePermissions('payments')
  const entries = getParticipantHistory(data, profile.id)
  const priority = data.paymentOrder[profile.id]
  return <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 sm:p-5">
    <dl className="grid grid-cols-2 gap-2 tabular-nums">
      {[
        ['Total abonado', formatMoney(totals.totalPaid)],
        ['Falta pagar', formatMoney(totals.totalDebt)],
        ['Promoción abonada', formatMoney(totals.promotionPaid) + ' / ' + formatMoney(totals.promotionExpected)],
        ['Extras abonados', formatMoney(totals.extrasPaid) + ' / ' + formatMoney(totals.extrasExpected)],
      ].map(([label, value]) => <div key={label} className="rounded-lg border bg-muted/20 p-2.5">
        <dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-sm font-semibold">{value}</dd>
      </div>)}
    </dl>
    <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span>Prioridad para elegir mesa</span>
        <Badge variant="secondary">{priority.rank !== null ? 'Puesto ' + priority.rank : totals.promotionDebt > 0 ? 'Promoción pendiente' : profile.inscrito ? 'Por confirmar' : 'Sin inscripción'}</Badge>
      </div>
      <dl className="flex flex-col gap-1 text-xs text-muted-foreground">
        {priority.completedOn && <div className="flex justify-between gap-2"><dt>Completó promoción</dt><dd>{formatPaymentDate(priority.completedOn, priority.completedSecond)}</dd></div>}
        <div className="flex justify-between gap-2"><dt>Último abono</dt><dd>{formatPaymentDate(priority.lastPaymentOn, priority.lastPaymentSecond)}</dd></div>
      </dl>
      {priority.completedOn && priority.usedHistoricalDate && <p className="text-xs text-muted-foreground">El cálculo incluye fechas y horas de los registros históricos.</p>}
    </div>
    {totals.refundable > 0 && <p className="text-sm text-event-transfer">Por devolver <strong>{formatMoney(totals.refundable)}</strong></p>}
    {totals.extrasApplied > 0 && <p className="text-sm text-muted-foreground">{formatMoney(totals.extrasApplied)} del excedente aplicado a extras.</p>}
    <div className="flex flex-wrap gap-2">
      {canCreate && data.closingReady && totals.promotionDebt > 0 && <Button aria-expanded={showPayment} onClick={() => setShowPayment(!showPayment)}>
        <BanknoteIcon data-icon="inline-start" />{showPayment ? 'Cerrar registro' : 'Registrar abono'}
      </Button>}
      {canEdit && data.closingReady && (totals.extrasAssignable > 0 || totals.extrasAssigned > 0) && <Button variant="outline" aria-expanded={showCredit}
        onClick={() => setShowCredit(!showCredit)}>{showCredit ? 'Cerrar asignación' : 'Aplicar excedente a extras'}</Button>}
    </div>
    {data.closingReady && showPayment && totals.promotionDebt > 0 && <ClosingPaymentForm profileId={profile.id} pending={totals.promotionDebt} onSaved={() => setShowPayment(false)} />}
    {data.closingReady && showCredit && <ApplyExtrasCredit profileId={profile.id} totals={totals} onSaved={() => setShowCredit(false)} />}
    <div className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><HistoryIcon className="size-4" />Historial de pagos</h3>
      {entries.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay pagos registrados.</p>}
      <ul className="flex flex-col gap-2">{entries.map((entry) => <HistoryItem key={entry.id} entry={entry} />)}</ul>
    </div>
  </div>
}

function ClosingPaymentForm({ profileId, pending, onSaved }: { profileId: string; pending: number; onSaved: () => void }) {
  const [id] = useState(() => crypto.randomUUID())
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(() => todayInLima.format(new Date()))
  const [reference, setReference] = useState('')
  const [voucher, setVoucher] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const submitting = useRef(false)
  const today = todayInLima.format(new Date())
  const value = Number(amount.replace(',', '.'))
  const valid = /^\d+(?:[.,]\d{1,2})?$/.test(amount) && value > 0 && value <= pending && Boolean(date) && date <= today
  return <form className="flex flex-col gap-3 rounded-xl border p-3" onSubmit={async (event) => {
    event.preventDefault()
    if (!valid || submitting.current) return
    submitting.current = true
    setSaving(true)
    try {
      const upload = await uploadPaymentVoucher({ id, profileId, file: voucher }, 'cierre')
      const { error } = await supabase.rpc('registrar_abono_cierre', {
        p_id: id, p_perfil_id: profileId, p_monto: value, p_fecha: date, p_referencia: reference.trim(), p_voucher_path: upload.path,
      })
      await discardRejectedVoucher(upload, error)
      if (error) throw error
      await refreshMesas()
      toast.success('Abono registrado')
      onSaved()
    } catch (error) {
      toast.error(error && typeof error === 'object' && 'message' in error ? String(error.message) : 'No se pudo registrar el abono')
    } finally {
      setSaving(false)
      submitting.current = false
    }
  }}>
    <FieldGroup className="gap-3">
      <Field>
        <FieldLabel htmlFor="cierre-importe">Importe (S/)</FieldLabel>
        <Input id="cierre-importe" required value={amount} inputMode="decimal" aria-describedby="cierre-maximo"
          disabled={saving} onChange={(event) => setAmount(event.target.value)} />
        <p id="cierre-maximo" className="text-xs text-muted-foreground">Pendiente de promoción {formatMoney(pending)}</p>
      </Field>
      <Field><FieldLabel htmlFor="cierre-fecha">Fecha del abono</FieldLabel>
        <Input id="cierre-fecha" type="date" value={date} required max={today} disabled={saving} onChange={(event) => setDate(event.target.value)} /></Field>
      <Field><FieldLabel htmlFor="cierre-ref">Referencia (opcional)</FieldLabel>
        <Input id="cierre-ref" value={reference} maxLength={200} disabled={saving} onChange={(event) => setReference(event.target.value)} /></Field>
      <Field>
        <FieldLabel htmlFor="cierre-comprobante">Comprobante (opcional)</FieldLabel>
        <Input id="cierre-comprobante" type="file" accept={VOUCHER_TYPES} disabled={saving} onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          if (!file) { setVoucher(null); return }
          const error = validateMesaVoucher(file)
          if (error) {
            toast.error(error)
            event.currentTarget.value = ''
            setVoucher(null)
          } else setVoucher(file)
        }} />
      </Field>
    </FieldGroup>
    <Button type="submit" disabled={saving || !valid}>{saving ? 'Guardando…' : 'Guardar abono'}</Button>
  </form>
}

function HistoryItem({ entry }: { entry: HistoryEntry }) {
  const [opening, setOpening] = useState(false)
  const openVoucher = async () => {
    if (!entry.voucher) return
    setOpening(true)
    try {
      if (entry.inscription) await openInscriptionVoucher(entry.voucher)
      else {
        const url = /^https?:\/\//i.test(entry.voucher) ? entry.voucher : await getMesaVoucherUrl(entry.voucher)
        window.open(url, '_blank', 'noopener,noreferrer')
      }
    } catch {
      toast.error('No se pudo abrir el comprobante')
    } finally {
      setOpening(false)
    }
  }
  const date = formatPaymentDate(entry.date)
  return <li className="flex items-start justify-between gap-2 rounded-lg border p-2.5 text-sm">
    <div className="min-w-0">
      <p className="font-medium">{entry.concept} {entry.ignored && <Badge variant="secondary">Sin efecto</Badge>}</p>
      <p className="wrap-break-word text-xs text-muted-foreground">{[date, entry.note].filter(Boolean).join(' · ')}</p>
      {entry.voucher && <Button variant="link" size="xs" className="p-0" disabled={opening} onClick={openVoucher}>
        <ImageIcon data-icon="inline-start" />Ver comprobante</Button>}
    </div>
    <span className="shrink-0 font-semibold tabular-nums">{formatMoney(entry.amount)}</span>
  </li>
}
