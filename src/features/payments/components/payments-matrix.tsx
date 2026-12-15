import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { ArrowRightLeftIcon, ChevronLeftIcon, ChevronRightIcon, DownloadIcon, EyeIcon, Loader2Icon, SearchIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { usePaymentsMatrix } from '../api/use-payments-matrix'
import { useModulePermissions } from '@/hooks/use-permissions'
import { formatMoney, getParticipantTotals, PROMOTION_GOAL } from '../utils/participant-totals'
import { comparePaymentPriority, type PaymentPriority } from '../utils/payment-order'
import { formatPaymentDate } from '../utils/payment-date'
import { exportPaymentsExcel } from '../utils/export-payments-excel'
import { ApplyExtrasCredit } from './apply-extras-credit'
import { ParticipantPaymentsDrawer } from './participant-payments-drawer'

const CreateInscripcionDialog = lazy(() => import('./create-inscripcion-dialog').then((module) => ({ default: module.CreateInscripcionDialog })))
const PAGE_SIZE = 10
const orderOptions = [
  { value: 'desc', label: 'Mayor a menor' },
  { value: 'asc', label: 'Menor a mayor' },
  { value: 'priority', label: 'Prioridad para mesas' },
]

function normalize(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

export function PaymentsMatrix() {
  const { canCreate: canCreatePayments, canEdit: canEditPayments } = useModulePermissions('payments')
  const { data, isLoading, error, mutate } = usePaymentsMatrix()
  const [search, setSearch] = useState('')
  const [order, setOrder] = useState('desc')
  const [requestedPage, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creditProfile, setCreditProfile] = useState<{
    id: string; name: string; totals: ReturnType<typeof getParticipantTotals>
  } | null>(null)
  const creditTrigger = useRef<HTMLButtonElement | null>(null)
  const creditReturnTo = useRef<HTMLButtonElement | null>(null)
  const [exporting, setExporting] = useState(false)

  const activeRows = useMemo(() => data?.perfilesInscritos
    .filter((profile) => profile.activo)
    .map((profile) => ({ profile, totals: getParticipantTotals(data, profile.id) })) ?? [], [data])
  const query = normalize(search.trim())
  const rows = activeRows.filter(({ profile }) => normalize(
    [profile.nombre_completo, profile.codigo_u, profile.dni].join(' '),
  ).includes(query)).sort((a, b) => {
    if (order === 'priority' && data) return comparePaymentPriority(a.profile, b.profile, data.paymentOrder)
    const difference = a.totals.totalPaid - b.totals.totalPaid
    return (order === 'asc' ? difference : -difference)
      || a.profile.nombre_completo.localeCompare(b.profile.nombre_completo, 'es')
  })

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const page = Math.min(requestedPage, pages)
  const start = (page - 1) * PAGE_SIZE
  const selected = activeRows.find(({ profile }) => profile.id === selectedId)

  if (error) return <div className="flex flex-col items-center gap-3 rounded-xl border p-8 text-center">
    <p role="alert">No se pudieron cargar los saldos de promoción.</p>
    <Button variant="outline" onClick={() => void mutate()}>Reintentar</Button>
  </div>

  if (isLoading || !data) return <p role="status" className="flex items-center gap-2 p-8 text-muted-foreground">
    <Loader2Icon className="size-4 motion-safe:animate-spin" /> Cargando pagos…
  </p>

  const metrics = [
    ['Meta de promoción', formatMoney(activeRows.length * PROMOTION_GOAL)],
    ['Total abonado', formatMoney(activeRows.reduce((sum, row) => sum + row.totals.totalPaid, 0))],
    ['Pendiente', formatMoney(activeRows.reduce((sum, row) => sum + row.totals.totalDebt, 0))],
    ['Por devolver', formatMoney(activeRows.reduce((sum, row) => sum + row.totals.refundable, 0))],
  ]

  return <section className="flex min-w-0 flex-col gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">Cierre de pagos</h1>
        <p className="text-sm text-muted-foreground">{activeRows.length} participantes activos · {formatMoney(PROMOTION_GOAL)} por persona hasta diciembre</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={exporting || !activeRows.length} onClick={async () => {
          setExporting(true)
          try {
            await exportPaymentsExcel(data)
            toast.success('Excel descargado')
          } catch {
            toast.error('No se pudo generar el Excel')
          } finally {
            setExporting(false)
          }
        }}>
          {exporting ? <Loader2Icon className="motion-safe:animate-spin" data-icon="inline-start" /> : <DownloadIcon data-icon="inline-start" />}
          Descargar Excel
        </Button>
        {canCreatePayments && <Suspense><CreateInscripcionDialog /></Suspense>}
      </div>
    </div>

    {!data.closingReady && (
      <p className="rounded-lg border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
        Vista del cierre con los pagos registrados. El registro de abonos de cierre y la asignación de excedentes se habilitarán con la actualización de la base.
      </p>
    )}
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {metrics.map(([label, value]) => <div key={label} className="rounded-xl border bg-card p-3">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="mt-1 font-semibold tabular-nums">{value}</dd>
      </div>)}
    </dl>

    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-48 flex-1 sm:max-w-80">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label="Buscar participante" placeholder="Buscar por nombre, código o DNI" className="pl-9" value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(1) }} />
      </div>
      <Select items={orderOptions} value={order} onValueChange={(value) => { if (value) { setOrder(value); setPage(1) } }}>
        <SelectTrigger aria-label="Ordenar participantes"><SelectValue /></SelectTrigger>
        <SelectContent><SelectGroup>{orderOptions.map((option) =>
          <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>,
        )}</SelectGroup></SelectContent>
      </Select>
    </div>

    {order === 'priority' && (
      <p className="text-sm text-muted-foreground">La prioridad usa la fecha y la hora registradas en Perú. Si falta la hora de cierre, ese día comparte puesto.</p>
    )}
    <div className="min-w-0 overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader><TableRow>
          <TableHead className="pl-3">Participante</TableHead>
          <TableHead className="hidden md:table-cell">Promoción</TableHead>
          <TableHead className="hidden md:table-cell">Extras</TableHead>
          <TableHead aria-sort={order === 'priority' ? 'ascending' : undefined} className="hidden lg:table-cell">Prioridad y fechas</TableHead>
          <TableHead aria-sort={order === 'desc' ? 'descending' : order === 'asc' ? 'ascending' : undefined} className="pr-3 text-right">Total abonado</TableHead>
          <TableHead className="hidden pr-3 text-right md:table-cell">Saldo</TableHead>
          <TableHead className="w-px pr-3 text-right"><span className="sr-only sm:not-sr-only">Acciones</span></TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {rows.length === 0 && <TableRow><TableCell colSpan={7} className="h-20 text-center text-muted-foreground">No hay participantes que coincidan.</TableCell></TableRow>}
          {rows.slice(start, start + PAGE_SIZE).map(({ profile, totals }) => {
            const payment = data.paymentOrder[profile.id]
            const canApplyCredit = canEditPayments && totals.extrasDebt > 0 && totals.extrasAssignable > totals.extrasApplied
            const creditButton = (className: string) => canApplyCredit && (
              <Button variant="ghost" size="xs" className={className} aria-haspopup="dialog"
                aria-label={'Usar excedente para extras de ' + profile.nombre_completo}
                onClick={(event) => {
                  creditTrigger.current = event.currentTarget
                  creditReturnTo.current = event.currentTarget.closest('tr')?.querySelector<HTMLButtonElement>('[data-payment-detail]') ?? null
                  setCreditProfile({ id: profile.id, name: profile.nombre_completo, totals })
                }}>
                <ArrowRightLeftIcon data-icon="inline-start" />Usar excedente
              </Button>
            )
            return <TableRow key={profile.id}>
              <TableCell className="min-w-0 py-2 pl-3 whitespace-normal">
                <Button variant="link" className="h-auto justify-start p-0 text-left whitespace-normal" onClick={() => setSelectedId(profile.id)}>
                  {profile.nombre_completo}
                </Button>
                <span className="block text-xs text-muted-foreground">{profile.codigo_u || profile.dni}</span>
                <PaymentDates payment={payment} complete={totals.promotionDebt === 0} className="mt-1 lg:hidden" />
                <div className="mt-1 flex flex-col items-start gap-1 md:hidden">
                  <BalanceStatus totals={totals} />
                  {creditButton('-ml-1.5')}
                </div>
              </TableCell>
              <TableCell className="hidden tabular-nums md:table-cell">{formatMoney(totals.promotionPaid)}<span className="block text-xs text-muted-foreground">de {formatMoney(totals.promotionExpected)}</span></TableCell>
              <TableCell className="hidden tabular-nums md:table-cell">{totals.extrasExpected ?
                <>{formatMoney(totals.extrasPaid)}<span className="block text-xs text-muted-foreground">de {formatMoney(totals.extrasExpected)}</span></>
                : <span className="text-muted-foreground">Sin cargo</span>}
                {creditButton('mt-0.5 -ml-1.5')}
              </TableCell>
              <TableCell className="hidden lg:table-cell"><PaymentDates payment={payment} complete={totals.promotionDebt === 0} /></TableCell>
              <TableCell className="pr-3 text-right font-semibold tabular-nums">{formatMoney(totals.totalPaid)}</TableCell>
              <TableCell className="hidden pr-3 text-right md:table-cell"><BalanceStatus totals={totals} /></TableCell>
              <TableCell className="pr-3 text-right">
                <Button variant="outline" size="sm" className="min-w-8 px-1.5 sm:px-2.5" aria-haspopup="dialog"
                  data-payment-detail aria-label={'Ver detalle de ' + profile.nombre_completo} onClick={() => setSelectedId(profile.id)}>
                  <EyeIcon data-icon="inline-start" /><span className="hidden sm:inline">Ver detalle</span>
                </Button>
              </TableCell>
            </TableRow>
          })}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t p-3">
        <p className="text-xs text-muted-foreground">{rows.length ? start + 1 : 0}–{Math.min(start + PAGE_SIZE, rows.length)} de {rows.length}</p>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon-sm" aria-label="Página anterior" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeftIcon /></Button>
          <span className="text-xs tabular-nums">{page} / {pages}</span>
          <Button variant="outline" size="icon-sm" aria-label="Página siguiente" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRightIcon /></Button>
        </div>
      </div>
    </div>

    <Dialog open={Boolean(creditProfile)} onOpenChange={(open) => { if (!open) setCreditProfile(null) }}>
      <DialogContent showCloseButton={false} overlayClassName="bg-black/35 supports-backdrop-filter:backdrop-blur-none"
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md motion-reduce:animate-none"
        finalFocus={() => creditTrigger.current?.isConnected ? creditTrigger.current : (creditReturnTo.current ?? false)}>
        <DialogClose render={<Button variant="ghost" size="icon-sm" className="absolute top-2 right-2" aria-label="Cerrar aplicación de excedente" />}><XIcon /></DialogClose>
        <DialogHeader className="pr-8">
          <DialogTitle>Aplicar excedente a extras</DialogTitle>
          <DialogDescription>{creditProfile?.name}</DialogDescription>
        </DialogHeader>
        {creditProfile && <ApplyExtrasCredit key={creditProfile.id} profileId={creditProfile.id}
          totals={creditProfile.totals} additional canSave={data.closingReady} onSaved={() => setCreditProfile(null)} />}
      </DialogContent>
    </Dialog>
    <ParticipantPaymentsDrawer selected={selected} data={data} onClose={() => setSelectedId(null)} />
  </section>
}

function PaymentDates({ payment, complete, className }: {
  payment: PaymentPriority
  complete: boolean
  className?: string
}) {
  return <div className={className}>
    {payment.rank !== null ? (
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary" aria-label={'Puesto ' + payment.rank}>#{payment.rank}</Badge>
        <span className="text-xs">Completó el {formatPaymentDate(payment.completedOn, payment.completedSecond)}</span>
      </div>
    ) : complete && <p className="text-xs text-muted-foreground">Sin puesto confirmado</p>}
    <p className="text-xs text-muted-foreground">
      {payment.lastPaymentOn ? 'Último abono el ' + formatPaymentDate(payment.lastPaymentOn, payment.lastPaymentSecond) : 'Sin abono fechado'}
    </p>
  </div>
}
function BalanceStatus({ totals }: { totals: ReturnType<typeof getParticipantTotals> }) {
  return <div className="flex flex-wrap gap-1 md:justify-end">
    {totals.totalDebt > 0 && <Badge variant="outline" className="text-event-extra">{totals.promotionDebt === 0 ? 'Extras pendientes' : 'Falta'} {formatMoney(totals.totalDebt)}</Badge>}
    {totals.refundable > 0 && <Badge variant="outline" className="text-event-transfer">Por devolver {formatMoney(totals.refundable)}</Badge>}
    {totals.totalDebt === 0 && totals.refundable === 0 && <Badge variant="outline" className="text-event-paid">Pagado</Badge>}
  </div>
}
