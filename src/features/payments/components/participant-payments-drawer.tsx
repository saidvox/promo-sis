import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { BanknoteIcon, CalendarIcon, CircleXIcon, HistoryIcon, ImageIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useIsMobile } from '@/hooks/use-mobile'
import { useModulePermissions } from '@/hooks/use-permissions'
import { supabase } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import { getMesaVoucherUrl } from '@/features/mesas/api/mesa-vouchers'
import { useMesaAction, type MesaAction } from '@/features/mesas/api/use-mesa-action'
import { openInscriptionVoucher } from '../utils/inscription-vouchers'
import type { MatrixData } from '../api/use-payments-matrix'
import { formatMoney, type getParticipantTotals } from '../utils/participant-totals'
import { getParticipantHistory, type HistoryEntry } from '../utils/participant-history'
import { formatPaymentDate, toPaymentDay } from '../utils/payment-date'
import { ApplyExtrasCredit } from './apply-extras-credit'
import { EditPaymentDate } from './edit-payment-date'
import { ParticipantPaymentForm } from './participant-payment-form'
import { ParticipantExtraSeats } from './participant-extra-seats'
import { RegisterSurplusRefund } from './register-surplus-refund'

type Row = { profile: MatrixData['perfilesInscritos'][number]; totals: ReturnType<typeof getParticipantTotals> }
export type ParticipantDetail = { id: string; section: 'pagos' | 'extras' }
const FamilyGuestsContent = lazy(() => import('@/features/mesas/components/family-guests-drawer').then(({ FamilyGuestsContent }) => ({ default: FamilyGuestsContent })))

export function ParticipantPaymentsDrawer({ selected, detail, data, open, onClose, onClosed, finalFocus }: {
  selected?: Row
  detail: ParticipantDetail | null
  data: MatrixData
  open: boolean
  onClose: () => void
  onClosed: () => void
  finalFocus: () => HTMLElement | false
}) {
  const mobile = useIsMobile()
  const { busy, onAction } = useMesaAction()
  return <Drawer open={open} onOpenChange={(nextOpen) => { if (!nextOpen && !busy) onClose() }} onOpenChangeComplete={(nextOpen) => { if (!nextOpen) onClosed() }}
    showSwipeHandle={mobile} swipeDirection={mobile ? 'down' : 'right'}>
    <DrawerContent finalFocus={finalFocus} overlayClassName="bg-black/55 backdrop-blur-[2px] duration-250 motion-reduce:transition-none motion-reduce:duration-0"
      className="border-foreground/15 bg-payments-panel shadow-2xl shadow-black/45 duration-280 after:bg-payments-panel data-[swipe-axis=x]:sm:[--drawer-content-width:33rem] data-[swipe-axis=y]:[--drawer-content-height:92dvh] data-[swipe-axis=y]:[--drawer-content-max-height:92dvh] motion-reduce:transition-none motion-reduce:duration-0 [&_[data-slot=drawer-swipe-handle]]:after:bg-foreground/30">
      <DrawerHeader className="relative border-b border-foreground/10 px-4 py-4 pr-16 group-data-[swipe-axis=y]/drawer-popup:text-left sm:px-5 sm:pr-16">
        <DrawerTitle className="text-lg font-semibold leading-tight tracking-tight">{selected?.profile.nombre_completo ?? 'Detalle de pagos'}</DrawerTitle>
        <DrawerDescription>{selected ? selected.profile.codigo_u || selected.profile.dni : 'Participante de la promoción'}</DrawerDescription>
        <DrawerClose render={<Button variant="outline" size="icon" className="absolute top-3 right-4 size-11 sm:right-5 sm:size-9" disabled={busy} aria-label="Cerrar detalle del participante" />}><XIcon /></DrawerClose>
      </DrawerHeader>
      {selected && detail ? <ParticipantDetails key={selected.profile.id} selected={selected} detail={detail} data={data} busy={busy} onAction={onAction} /> :
        <p className="p-5 text-sm text-muted-foreground">El participante no está disponible en el cierre de pagos.</p>}
    </DrawerContent>
  </Drawer>
}

function ParticipantDetails({ selected, detail, data, busy, onAction }: {
  selected: Row; detail: ParticipantDetail; data: MatrixData; busy: boolean; onAction: MesaAction
}) {
  const { profile, totals } = selected
  const { canView: canViewGuests } = useModulePermissions('mesas')
  const [guestsVisited, setGuestsVisited] = useState(false)
  const rank = data.paymentOrder[profile.id]?.rank
  const extras = data.extraSeats[profile.id]?.extras_usados ?? 0
  return <>
    <Tabs defaultValue={detail.section} className="min-h-0 flex-1 flex-col gap-0" onValueChange={(value, event) => {
      if (busy) { event.cancel(); return }
      if (value === 'invitados') setGuestsVisited(true)
    }}>
      <div className="flex shrink-0 flex-col gap-3 border-b border-foreground/10 px-4 pt-3 pb-2.5 sm:px-5">
        <dl className="grid grid-cols-[1.2fr_1fr_1fr] divide-x overflow-hidden rounded-lg border border-foreground/10 bg-background/45 tabular-nums">
          <div className="min-w-0 bg-event-extra/5 p-2.5"><dt className="text-xs text-muted-foreground">Falta pagar</dt><dd className={totals.totalDebt > 0 ? 'mt-0.5 text-base font-semibold text-event-extra' : 'mt-0.5 text-base font-semibold text-event-paid'}>{formatMoney(totals.totalDebt)}</dd></div>
          <div className="min-w-0 p-2.5"><dt className="text-xs text-muted-foreground">Prioridad</dt><dd className="mt-0.5 text-base font-semibold">{rank != null ? 'Puesto ' + rank : 'Sin puesto'}</dd></div>
          <div className="min-w-0 p-2.5"><dt className="text-xs text-muted-foreground">Extras en uso</dt><dd className="mt-0.5 text-base font-semibold">{extras}</dd></div>
        </dl>
        <TabsList className="flex h-auto w-full gap-1 bg-background/45" aria-label="Detalle del participante">
          <TabsTrigger value="pagos" className="min-h-11 px-2 data-active:border-foreground/15 data-active:bg-payments-panel md:min-h-9">Pagos</TabsTrigger>
          <TabsTrigger value="extras" className="min-h-11 px-2 data-active:border-foreground/15 data-active:bg-payments-panel md:min-h-9">Cupos y extras</TabsTrigger>
          {canViewGuests && <TabsTrigger value="invitados" className="min-h-11 px-2 data-active:border-foreground/15 data-active:bg-payments-panel md:min-h-9">Invitados</TabsTrigger>}
        </TabsList>
      </div>
      <TabsContent value="pagos" className="custom-scrollbar min-h-0 overflow-y-auto p-4 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-180 sm:p-5">
        <ParticipantPaymentSummary selected={selected} data={data} busy={busy} onAction={onAction} />
      </TabsContent>
      <TabsContent value="extras" className="custom-scrollbar min-h-0 overflow-y-auto p-4 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-180 sm:p-5">
        <ParticipantExtraSeats profile={profile} busy={busy} onAction={onAction} />
      </TabsContent>
      {canViewGuests && <TabsContent value="invitados" keepMounted className="custom-scrollbar min-h-0 overflow-y-auto p-4 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-180 sm:p-5">
        {guestsVisited && <Suspense fallback={<Skeleton className="h-24" />}><FamilyGuestsContent profile={profile} open /></Suspense>}
      </TabsContent>}
    </Tabs>
  </>
}

function ParticipantPaymentSummary({ selected: { profile, totals }, data, busy, onAction }: {
  selected: Row; data: MatrixData; busy: boolean; onAction: MesaAction
}) {
  const [expanded, setExpanded] = useState<string[]>([])
  const [historyAction, setHistoryAction] = useState<{ key: string; type: 'date' | 'annul' } | null>(null)
  const [today, setToday] = useState(() => toPaymentDay(new Date().toISOString()))
  const { canCreate, canEdit, canDelete } = useModulePermissions('payments')
  const { canEdit: canManageSeats } = useModulePermissions('mesas')
  const { canCreate: canCreateExpense } = useModulePermissions('expenses')
  const entries = getParticipantHistory(data, profile.id)
  const priority = data.paymentOrder[profile.id]
  const canRecordPromotion = canCreate && data.closingReady && totals.promotionDebt > 0
  const canRecordExtras = canManageSeats && totals.extrasDebt > 0
  const canRegisterRefund = canEdit && canCreateExpense && totals.refundable > 0
    && data.closingBalances[profile.id]?.devuelto != null
  const canManageAnnulment = (entry: HistoryEntry) => entry.kind === 'extra' ? canManageSeats : canDelete
  const hasExpiredAnnulment = entries.some((entry) => entry.annulment && canManageAnnulment(entry)
    && toPaymentDay(entry.annulment.recordedAt) !== today)
  const closeForm = () => setExpanded([])

  useEffect(() => {
    if (!today) return
    const midnight = Date.parse(today + 'T00:00:00-05:00') + 86_400_000
    const timeout = window.setTimeout(() => setToday(toPaymentDay(new Date().toISOString())), Math.max(0, midnight - Date.now()))
    return () => window.clearTimeout(timeout)
  }, [today])

  return <div className="flex flex-col gap-4">
    <div className="space-y-2 tabular-nums">
      <dl className="grid grid-cols-2 divide-x divide-foreground/10 rounded-lg border border-foreground/10 bg-event-paid/5">
        <div className="p-3">
          <dt className="text-sm text-muted-foreground">Total abonado</dt>
          <dd className="mt-0.5 text-lg font-semibold text-event-paid">{formatMoney(totals.totalPaid)}</dd>
        </div>
        <div className="p-3">
          <dt className="text-sm text-muted-foreground">Pagado en extras</dt>
          <dd className="mt-0.5 text-lg font-semibold">{formatMoney(totals.extrasPaid)}</dd>
        </div>
      </dl>
      <section aria-label="Saldo pendiente" className="rounded-lg border border-foreground/10 bg-background/35 p-3 text-sm">
        <h3 className="font-medium">Saldo pendiente</h3>
        <dl className="mt-2 flex flex-col gap-1.5">
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Promoción</dt>
            <dd className={totals.promotionDebt > 0 ? 'font-semibold text-event-extra' : undefined}>{formatMoney(totals.promotionDebt)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Extras</dt>
            <dd className={totals.extrasDebt > 0 ? 'font-semibold text-event-extra' : undefined}>{formatMoney(totals.extrasDebt)}</dd>
          </div>
        </dl>
      </section>
      {totals.refundable > 0 && <dl className="flex justify-between gap-2 px-3 py-1 text-sm text-event-transfer">
        <dt>Por devolver</dt><dd className="font-semibold">{formatMoney(totals.refundable)}</dd>
      </dl>}
    </div>
    <Accordion className="gap-2" value={expanded} onValueChange={(values, event) => {
      if (busy) { event.cancel(); return }
      setExpanded(values)
      if (!values.includes('history')) setHistoryAction(null)
    }}>
      {profile.activo && data.closingReady && (canEdit || canManageSeats) && <ApplyExtrasCredit profileId={profile.id}
        totals={totals} busy={busy} onAction={onAction} onSaved={closeForm} />}
      {canRegisterRefund && <RegisterSurplusRefund profileId={profile.id} refundable={totals.refundable}
        busy={busy} onAction={onAction} onSaved={closeForm} />}
      {(canRecordPromotion || canRecordExtras) && <AccordionItem value="pay" className="rounded-lg border border-foreground/15 bg-background/35">
        <AccordionTrigger className="bg-primary font-semibold text-primary-foreground hover:bg-primary/90 aria-expanded:bg-transparent aria-expanded:text-foreground">
          <BanknoteIcon className="size-4 shrink-0" aria-hidden="true" />Registrar pago
        </AccordionTrigger>
        <AccordionContent className="px-0 pb-0">
          <ParticipantPaymentForm profileId={profile.id} promotionDebt={totals.promotionDebt} extrasDebt={totals.extrasDebt}
            canRecordPromotion={canRecordPromotion} canRecordExtras={canRecordExtras} busy={busy} onAction={onAction} onSaved={closeForm} />
        </AccordionContent>
      </AccordionItem>}
      {priority && <AccordionItem value="priority" className="rounded-lg border border-foreground/10">
        <AccordionTrigger><CalendarIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />Fechas de prioridad</AccordionTrigger>
        <AccordionContent>
          <dl className="flex flex-col gap-2 text-sm">
            {priority.completedOn && <div className="flex flex-wrap justify-between gap-x-2"><dt className="text-muted-foreground">Completó promoción</dt><dd>{formatPaymentDate(priority.completedOn, priority.completedSecond)}</dd></div>}
            <div className="flex flex-wrap justify-between gap-x-2"><dt className="text-muted-foreground">Último abono</dt><dd>{formatPaymentDate(priority.lastPaymentOn, priority.lastPaymentSecond)}</dd></div>
          </dl>
          {priority.usedHistoricalDate && <p className="mt-2 text-xs text-muted-foreground">El cálculo incluye fechas y horas de los registros históricos.</p>}
        </AccordionContent>
      </AccordionItem>}
      <AccordionItem value="history" className="rounded-lg border border-foreground/10">
        <AccordionTrigger><HistoryIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />Historial de pagos</AccordionTrigger>
        <AccordionContent>
          {hasExpiredAnnulment && <p className="mb-2 text-xs text-muted-foreground">Puedes anular un pago hasta la medianoche del día en que lo registraste (hora de Perú).</p>}
          {entries.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no hay pagos registrados.</p> :
            <ul className="flex flex-col gap-2">{entries.map((entry) => {
              const key = entry.kind + '-' + entry.id
              const target = canEdit ? entry.dateTarget : undefined
              const canAnnul = entry.annulment !== undefined && canManageAnnulment(entry)
                && toPaymentDay(entry.annulment.recordedAt) === today
              const action = historyAction?.key === key ? historyAction.type : undefined
              const closeEditor = () => setHistoryAction(null)
              let editor: ReactNode = null
              if (target && action === 'date') editor = <EditPaymentDate profileId={profile.id} target={target}
                recordedDate={entry.date} busy={busy} onAction={onAction} onClose={closeEditor} />
              if (canAnnul && action === 'annul') editor = <ConfirmAnnulPayment entry={entry} profileId={profile.id}
                busy={busy} onAction={onAction} onClose={closeEditor} />
              return <HistoryItem key={key} entry={entry} editor={editor} busy={busy}
                onEditDate={target && !editor ? () => setHistoryAction({ key, type: 'date' }) : undefined}
                onAnnul={canAnnul && !editor ? () => setHistoryAction({ key, type: 'annul' }) : undefined} />
            })}</ul>}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  </div>
}

function ConfirmAnnulPayment({ entry, profileId, busy, onAction, onClose }: {
  entry: HistoryEntry; profileId: string; busy: boolean; onAction: MesaAction; onClose: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [])

  return <div className="flex flex-col gap-2">
    <h4 ref={heading} tabIndex={-1} className="font-semibold outline-none">¿Anular este pago?</h4>
    <p className="text-sm text-muted-foreground">Se anulará el pago de {formatMoney(entry.annulment?.amount ?? entry.amount)} y se recalcularán los saldos. El registro y su comprobante quedarán en el historial.</p>
    <div className="grid grid-cols-2 gap-2 md:flex md:justify-end">
      <Button type="button" variant="outline" className="min-h-11 md:min-h-9" disabled={busy} onClick={onClose}>Volver</Button>
      <Button type="button" variant="destructive" className="min-h-11 md:min-h-9" disabled={busy} onClick={async () => {
        const saved = await onAction(() => entry.kind === 'extra'
          ? supabase.rpc('anular_registro_mesa', { p_tipo: 'abono', p_id: entry.id })
          : supabase.rpc('anular_abono_promocion', { p_id: entry.id, p_perfil_id: profileId }), 'Pago anulado')
        if (saved) onClose()
      }}>{busy ? 'Anulando…' : 'Anular pago'}</Button>
    </div>
  </div>
}

function HistoryItem({ entry, onAnnul, onEditDate, editor, busy }: {
  entry: HistoryEntry; onAnnul?: () => void; onEditDate?: () => void; editor: ReactNode; busy: boolean
}) {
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
  const hasThreeActions = Boolean(entry.voucher && onEditDate && onAnnul)
  const actionClassName = cn(
    'min-h-11 md:min-h-9',
    hasThreeActions && 'max-sm:h-auto max-sm:min-h-12 max-sm:min-w-0 max-sm:flex-col max-sm:gap-1 max-sm:px-0.5 max-sm:py-1.5 max-sm:text-xs max-sm:leading-tight max-sm:whitespace-normal max-sm:has-data-[icon=inline-start]:pl-0.5',
  )
  return <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 rounded-lg border border-foreground/10 bg-background/35 p-2.5 text-sm">
    <div className="min-w-0">
      <p className="font-medium">{entry.concept} {entry.ignored && <Badge variant="secondary">{entry.annulled ? 'Anulado' : 'Sin efecto'}</Badge>}</p>
      <p className="wrap-break-word text-xs text-muted-foreground">{[date, entry.note].filter(Boolean).join(' · ')}</p>
    </div>
    <span className={cn('text-right font-semibold whitespace-nowrap tabular-nums', entry.kind === 'refund' && 'text-event-transfer')}>{formatMoney(entry.amount)}</span>
    {(entry.voucher || onAnnul || onEditDate) && <div className={cn(
      'col-span-2 mt-1.5 flex flex-wrap items-stretch gap-1.5 border-t border-foreground/10 pt-1.5',
      hasThreeActions && 'max-sm:grid max-sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)] max-sm:gap-1',
    )}>
      {entry.voucher && <Button type="button" variant="outline" size="sm" className={actionClassName}
        aria-label="Ver comprobante" disabled={opening} onClick={openVoucher}>
        <ImageIcon data-icon="inline-start" aria-hidden="true" />Comprobante
      </Button>}
      {onEditDate && <Button type="button" variant="ghost" size="sm" className={actionClassName} disabled={busy} onClick={onEditDate}>
        <CalendarIcon data-icon="inline-start" />Editar fecha
      </Button>}
      {onAnnul && <Button type="button" variant="ghost" size="sm" className={cn(actionClassName, 'text-destructive hover:text-destructive')}
        disabled={busy} onClick={onAnnul}>
        <CircleXIcon data-icon="inline-start" aria-hidden="true" />Anular pago
      </Button>}
    </div>}
    {editor && <div className="col-span-2 mt-2 border-t pt-2">{editor}</div>}
  </li>
}
