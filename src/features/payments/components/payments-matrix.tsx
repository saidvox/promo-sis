import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { ArrowDownUpIcon, ChevronLeftIcon, ChevronRightIcon, FileSpreadsheetIcon, Loader2Icon, SearchIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { usePaymentsMatrix } from '../api/use-payments-matrix'
import { useModulePermissions } from '@/hooks/use-permissions'
import { formatMoney, getParticipantTotals, PROMOTION_GOAL } from '../utils/participant-totals'
import { comparePaymentPriority } from '../utils/payment-order'
import { exportPaymentsExcel } from '../utils/export-payments-excel'
import { ParticipantPaymentsDrawer, type ParticipantDetail } from './participant-payments-drawer'

const CreateInscripcionDialog = lazy(() => import('./create-inscripcion-dialog').then((module) => ({ default: module.CreateInscripcionDialog })))
const PAGE_SIZE = 10
const orderOptions = [
  { value: 'desc', label: 'Mayor total abonado' },
  { value: 'asc', label: 'Menor total abonado' },
  { value: 'priority', label: 'Prioridad para mesas' },
  { value: 'ranked', label: 'Solo con puesto' },
  { value: 'name', label: 'Por nombre' },
]

function normalize(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

export function PaymentsMatrix({ initialParticipantId, clearInitialParticipant }: {
  initialParticipantId: string | null; clearInitialParticipant: () => void
}) {
  const { canCreate: canCreatePayments } = useModulePermissions('payments')
  const { data, isLoading, error, mutate } = usePaymentsMatrix()
  const [search, setSearch] = useState('')
  const [order, setOrder] = useState('desc')
  const [requestedPage, setPage] = useState(1)
  const [detail, setDetail] = useState<ParticipantDetail | null>(initialParticipantId ? { id: initialParticipantId, section: 'pagos' } : null)
  const [detailOpen, setDetailOpen] = useState(Boolean(initialParticipantId))
  const detailTrigger = useRef<HTMLButtonElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const [exporting, setExporting] = useState(false)
  const openDetail = (participant: ParticipantDetail) => {
    setDetail(participant)
    setDetailOpen(true)
  }

  const activeRows = useMemo(() => data?.perfilesInscritos
    .filter((profile) => profile.activo)
    .map((profile) => ({ profile, totals: getParticipantTotals(data, profile.id) })) ?? [], [data])
  const query = normalize(search.trim())
  const byPriority = order === 'priority' || order === 'ranked'
  const rows = activeRows.filter(({ profile }) => (order !== 'ranked' || data?.paymentOrder[profile.id]?.rank != null) && normalize(
    [profile.nombre_completo, profile.codigo_u, profile.dni].join(' '),
  ).includes(query)).sort((a, b) => {
    if (byPriority && data) return comparePaymentPriority(a.profile, b.profile, data.paymentOrder)
    const byName = a.profile.nombre_completo.localeCompare(b.profile.nombre_completo, 'es')
    if (order === 'name') return byName
    const difference = a.totals.totalPaid - b.totals.totalPaid
    return (order === 'asc' ? difference : -difference) || byName
  })

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const page = Math.min(requestedPage, pages)
  const start = (page - 1) * PAGE_SIZE
  const selected = activeRows.find(({ profile }) => profile.id === detail?.id)

  if (error) return <div className="flex flex-col items-center gap-3 rounded-xl border p-8 text-center">
    <p role="alert">No se pudieron cargar los saldos de promoción.</p>
    <Button variant="outline" onClick={() => void mutate()}>Reintentar</Button>
  </div>

  if (isLoading || !data) return <p role="status" className="flex items-center gap-2 p-8 text-muted-foreground">
    <Loader2Icon className="size-4 motion-safe:animate-spin" /> Cargando pagos…
  </p>

  const metrics = [
    { label: 'Meta de promoción', amount: activeRows.length * PROMOTION_GOAL, tone: 'text-foreground', surface: 'bg-card' },
    { label: 'Total abonado', amount: activeRows.reduce((sum, row) => sum + row.totals.totalPaid, 0), tone: 'text-event-paid', surface: 'bg-[color-mix(in_oklab,var(--color-card),var(--color-event-paid)_7%)]' },
    { label: 'Pendiente', amount: activeRows.reduce((sum, row) => sum + row.totals.totalDebt, 0), tone: 'text-event-extra', surface: 'bg-[color-mix(in_oklab,var(--color-card),var(--color-event-extra)_7%)]' },
    { label: 'Por devolver', amount: activeRows.reduce((sum, row) => sum + row.totals.refundable, 0), tone: 'text-event-transfer', surface: 'bg-[color-mix(in_oklab,var(--color-card),var(--color-event-transfer)_7%)]' },
  ]

  return <section className="flex min-w-0 flex-col gap-4">
    <div className="flex items-center justify-end gap-2">
      {canCreatePayments && <Suspense><CreateInscripcionDialog className="min-w-0 flex-1 md:flex-none" /></Suspense>}
      <Button variant="outline" size="icon" aria-label="Descargar Excel" title="Descargar Excel" className="size-11 shrink-0 text-muted-foreground md:size-9"
        disabled={exporting || !activeRows.length} onClick={async () => {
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
        {exporting ? <Loader2Icon className="motion-safe:animate-spin" /> : <FileSpreadsheetIcon />}
      </Button>
    </div>

    {!data.closingReady && (
      <p className="rounded-lg border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
        Los abonos de cierre estarán disponibles al actualizar la base de datos.
      </p>
    )}
    <dl aria-label="Resumen de pagos" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-4">
      {metrics.map(({ label, amount, tone, surface }) => <div key={label} className={cn('min-w-0 px-3 py-2.5', surface)}>
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className={cn('mt-0.5 font-semibold tabular-nums', tone)}>{formatMoney(amount)}</dd>
      </div>)}
    </dl>

    <InputGroup className="h-11 sm:max-w-xl md:h-10">
      <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
      <InputGroupInput ref={searchInput} type="search" aria-label="Buscar participante" placeholder="Nombre, código o DNI" className="h-full" value={search}
        onChange={(event) => { setSearch(event.target.value); setPage(1) }} />
      <InputGroupAddon align="inline-end" className="h-full shrink-0 border-l p-0">
        <Select items={orderOptions} value={order} onValueChange={(value) => { if (value) { setOrder(value); setPage(1) } }}>
          <SelectTrigger aria-label="Ordenar participantes" aria-description={orderOptions.find(({ value }) => value === order)?.label}
            data-custom-order={order !== 'desc' || undefined} className="min-h-[42px] rounded-l-none border-0 bg-transparent px-2.5 focus-visible:ring-inset data-[custom-order=true]:text-event-transfer md:min-h-[38px] dark:bg-transparent">
            <ArrowDownUpIcon aria-hidden="true" /><span className="sm:hidden">Orden</span><span className="hidden sm:inline-flex"><SelectValue /></span>
          </SelectTrigger>
          <SelectContent align="end" alignItemWithTrigger={false} className="min-w-48 motion-reduce:animate-none"><SelectGroup>{orderOptions.map((option) =>
            <SelectItem className="min-h-10 md:min-h-8" key={option.value} value={option.value}>{option.label}</SelectItem>,
          )}</SelectGroup></SelectContent>
        </Select>
      </InputGroupAddon>
    </InputGroup>

    {byPriority && (
      <p className="text-sm text-muted-foreground">La prioridad usa la fecha y la hora registradas en Perú. Si falta la hora de cierre, ese día comparte puesto.</p>
    )}
    <div className="min-w-0 overflow-hidden rounded-xl border bg-card">
      <Table aria-label="Participantes y saldos">
        <TableHeader><TableRow>
          <TableHead className="pl-3">Participante</TableHead>
          <TableHead aria-sort={byPriority ? 'ascending' : undefined} className="hidden md:table-cell">Prioridad</TableHead>
          <TableHead className="hidden md:table-cell">Extras</TableHead>
          <TableHead aria-sort={order === 'desc' ? 'descending' : order === 'asc' ? 'ascending' : undefined} className="hidden text-right md:table-cell">Total abonado</TableHead>
          <TableHead className="pr-3 text-right">Saldo</TableHead>
          <TableHead className="w-11 p-0"><span className="sr-only">Detalle</span></TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {rows.length === 0 && <TableRow><TableCell colSpan={6} className="h-20 text-center text-muted-foreground">No hay participantes que coincidan.</TableCell></TableRow>}
          {rows.slice(start, start + PAGE_SIZE).map(({ profile, totals }) => {
            const rank = data.paymentOrder[profile.id]?.rank
            const extras = data.extraSeats[profile.id]
            const used = extras?.extras_usados ?? 0
            const free = extras?.disponibles ?? 0
            const extrasLabel = `${used} en uso · ${free} ${free === 1 ? 'libre' : 'libres'}`
            return <TableRow key={profile.id} className="group/participant relative isolate hover:bg-accent/55 focus-within:bg-accent/60 motion-reduce:transition-none" data-state={selected?.profile.id === profile.id ? 'selected' : undefined}>
              <TableCell className="min-w-0 py-2 pl-3 whitespace-normal">
                <span className="block font-semibold leading-tight">{profile.nombre_completo}</span>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  <span>{profile.codigo_u || profile.dni}</span>
                  {byPriority && rank != null && <span className="md:hidden">· Puesto {rank}</span>}
                </div>
              </TableCell>
              <TableCell className="hidden md:table-cell">
                {rank != null ? <Badge variant="secondary">Puesto {rank}</Badge> : <span className="text-xs text-muted-foreground">Sin puesto</span>}
              </TableCell>
              <TableCell className="hidden tabular-nums md:table-cell">
                {extras ? extrasLabel : <span className="text-muted-foreground">Por preparar</span>}
              </TableCell>
              <TableCell className="hidden text-right font-semibold tabular-nums md:table-cell">{formatMoney(totals.totalPaid)}</TableCell>
              <TableCell className="text-right"><BalanceStatus totals={totals} /></TableCell>
              <TableCell className="p-0 pr-1.5">
                <Button variant="ghost" size="icon" className="size-10 cursor-pointer text-muted-foreground after:absolute after:inset-0 after:z-1 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset active:translate-none group-hover/participant:text-foreground"
                  aria-haspopup="dialog" aria-label={'Ver detalle de ' + profile.nombre_completo} onClick={(event) => {
                    detailTrigger.current = event.currentTarget
                    openDetail({ id: profile.id, section: 'pagos' })
                  }}><ChevronRightIcon /></Button>
              </TableCell>
            </TableRow>
          })}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t p-3">
        <p className="text-xs text-muted-foreground">{pages > 1 ? `${start + 1}–${Math.min(start + PAGE_SIZE, rows.length)} de ${rows.length}` : `${rows.length} ${rows.length === 1 ? 'participante' : 'participantes'}`}</p>
        {pages > 1 && <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" className="size-11 md:size-9" aria-label="Página anterior" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeftIcon /></Button>
          <span className="text-xs tabular-nums">{page} / {pages}</span>
          <Button variant="outline" size="icon" className="size-11 md:size-9" aria-label="Página siguiente" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRightIcon /></Button>
        </div>}
      </div>
    </div>

    <ParticipantPaymentsDrawer selected={selected} detail={detail} data={data} open={detailOpen}
      onOpenParticipant={(id) => openDetail({ id, section: 'extras', action: 'edit' })}
      onClose={() => setDetailOpen(false)}
      onClosed={() => { setDetail(null); if (initialParticipantId) clearInitialParticipant() }}
      finalFocus={() => detailTrigger.current?.isConnected ? detailTrigger.current : searchInput.current ?? false} />
  </section>
}

function BalanceStatus({ totals }: { totals: ReturnType<typeof getParticipantTotals> }) {
  return <div className="flex flex-col items-end gap-0.5 tabular-nums">
    {totals.totalDebt > 0 && <><span className="font-semibold text-event-extra">{formatMoney(totals.totalDebt)}</span><span className="hidden text-xs text-muted-foreground md:inline">{totals.promotionDebt === 0 ? 'Extras pendientes' : 'Pendiente'}</span></>}
    {totals.refundable > 0 && <span className={totals.totalDebt > 0 ? 'hidden text-xs text-event-transfer md:inline' : 'text-xs text-event-transfer'}>Por devolver {formatMoney(totals.refundable)}</span>}
    {totals.totalDebt === 0 && totals.refundable === 0 && <Badge variant="outline" className="text-event-paid">Pagado</Badge>}
  </div>
}
