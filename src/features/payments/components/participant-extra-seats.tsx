import { useId, useRef, useState } from 'react'
import { ArmchairIcon, ArrowRightIcon, ArrowRightLeftIcon, HistoryIcon, LocateFixedIcon, SaveIcon } from 'lucide-react'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { getPageHref } from '@/hooks/use-navigation'
import { useModulePermissions } from '@/hooks/use-permissions'
import { supabase } from '@/lib/supabase/client'
import type { MesaCesion, MesaResumen } from '@/types/mesas.types'
import { useMesas, type MesasData } from '@/features/mesas/api/use-mesas'
import type { MesaAction } from '@/features/mesas/api/use-mesa-action'
import { ParticipantPicker } from '@/features/mesas/components/participant-picker'
import { QuantityStepper } from '@/features/mesas/components/quantity-stepper'
import type { MatrixData } from '../api/use-payments-matrix'
import { formatMoney } from '../utils/participant-totals'

const EXTRA_PRICE = 40
const SEATS_PER_TABLE = 8
const MAX_EXTRAS = 500
export type ExtraSeatAction = 'edit' | 'release' | 'transfer' | 'history'
type Profile = MatrixData['perfilesInscritos'][number]
type Props = {
  profile: Profile
  profiles: Profile[]
  action?: ExtraSeatAction
  onActionChange: (action?: ExtraSeatAction) => void
  busy: boolean
  onAction: MesaAction
  onOpenParticipant: (id: string) => void
  onAnnul: (id: string) => void
}

export function ParticipantExtraSeats(props: Props) {
  const { data, error, mutate } = useMesas()
  if (error) return <div role="alert" className="flex flex-col items-start gap-2">
    <p>No se pudieron cargar los cupos.</p>
    <Button variant="outline" size="sm" onClick={() => void mutate()}>Reintentar</Button>
  </div>
  if (!data) return <Skeleton className="h-28" aria-label="Cargando cupos" />
  const summary = data.resumen.find(({ perfil_id }) => perfil_id === props.profile.id)
  if (!summary) return <p className="text-sm text-muted-foreground">Los cupos de esta persona aún no están disponibles.</p>
  return <ExtraSeatsDetail {...props} data={data} summary={summary} />
}

function ExtraSeatsDetail({ profile, profiles, data, summary, action, onActionChange, busy, onAction, onOpenParticipant, onAnnul }: Props & {
  data: MesasData; summary: MesaResumen
}) {
  const { canEdit, canView } = useModulePermissions('mesas')
  const [transferredTo, setTransferredTo] = useState<Profile>()
  const assignment = data.objetos.find((object) => object.perfil_id === profile.id)
  const seats = data.asientos.filter((seat) => seat.perfil_id === profile.id)
  const transfers = data.cesiones.filter((transfer) => transfer.origen_id === profile.id || transfer.destino_id === profile.id)
  const profilesById = new Map(profiles.map((item) => [item.id, item]))
  const summaries = new Map(data.resumen.map((item) => [item.perfil_id, item]))
  const recipients = profiles.filter((item) => item.activo && item.id !== profile.id && summaries.has(item.id))
  const canTransfer = canEdit && summary.disponibles > 0 && recipients.length > 0
  const paidCents = Math.round((Number(summary.costo_extras) - Number(summary.saldo_extras)) * 100)
  const minimum = Math.max(0, Math.ceil(paidCents / (EXTRA_PRICE * 100)))
  const releasable = Math.max(0, summary.extras_usados - minimum)
  const releasing = action === 'release'
  const sharedSeats = data.objetos.filter(({ tipo }) => tipo === 'mesa_extras').length * SEATS_PER_TABLE
  const availableSeats = sharedSeats - data.asientos.length + seats.length
  const seatsByTable = new Map<string, number>()
  for (const seat of seats) seatsByTable.set(seat.objeto_id, (seatsByTable.get(seat.objeto_id) ?? 0) + 1)
  const activeDonors = new Set(transfers.filter(({ anulada, destino_id }) => !anulada && destino_id === profile.id).map(({ origen_id }) => origen_id))

  return <div className="flex flex-col gap-4">
    <dl className="grid grid-cols-2 divide-x rounded-lg border border-foreground/10 bg-background/40 tabular-nums">
      <div className="p-3"><dt className="text-xs text-muted-foreground">Extras en uso</dt><dd className="text-lg font-semibold">{summary.extras_usados}{summary.cupos_extra > 0 && <span className="ml-1 text-xs font-normal text-muted-foreground">de {summary.cupos_extra}</span>}</dd></div>
      <div className="p-3"><dt className="text-xs text-muted-foreground">Cupos libres</dt><dd className="text-lg font-semibold">{summary.disponibles}</dd></div>
    </dl>
    {(summary.recibidos > 0 || summary.cedidos > 0) && <div className="flex flex-wrap gap-x-3 gap-y-1 px-0.5 text-xs text-muted-foreground tabular-nums">
      <span>{summary.cupos_extra - summary.recibidos + summary.cedidos} iniciales</span>
      {summary.recibidos > 0 && <span className="text-event-transfer">+{summary.recibidos} recibidos de {activeDonors.size} {activeDonors.size === 1 ? 'persona' : 'personas'}</span>}
      {summary.cedidos > 0 && <span>−{summary.cedidos} cedidos</span>}
    </div>}
    {(canEdit || transfers.length > 0) && <Accordion className="gap-2" value={releasing ? ['edit'] : action ? [action] : []} onValueChange={(values, event) => {
      if (busy) { event.cancel(); return }
      setTransferredTo(undefined)
      onActionChange(values[0] as ExtraSeatAction | undefined)
    }}>
      {canEdit && <AccordionItem value="edit" className="rounded-lg border border-foreground/10">
        <AccordionTrigger><ArmchairIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />Cambiar extras en uso</AccordionTrigger>
        <AccordionContent><EditExtraSeats key={releasing ? 'release' : 'edit'} summary={summary} minimum={minimum}
          availableSeats={assignment ? availableSeats : undefined} releasing={releasing} busy={busy} onAction={onAction}
          onSaved={() => onActionChange(releasing ? 'transfer' : undefined)} /></AccordionContent>
      </AccordionItem>}
      {canEdit && <AccordionItem value="transfer" className="rounded-lg border border-foreground/10">
        <AccordionTrigger><ArrowRightLeftIcon className="size-4 shrink-0 text-event-transfer" aria-hidden="true" />Ceder cupos</AccordionTrigger>
        <AccordionContent className="flex flex-col gap-3">
          {releasable > 0 && recipients.length > 0 && <Button type="button" variant="outline" className="min-h-11 w-fit md:min-h-9"
            disabled={busy} onClick={() => onActionChange('release')}>
            Liberar {releasable} {releasable === 1 ? 'extra' : 'extras'} sin abono
          </Button>}
          {canTransfer ? <TransferExtraSeats profile={profile} summary={summary} recipients={recipients} summaries={summaries}
            busy={busy} onAction={onAction} onSaved={(recipient) => { setTransferredTo(recipient); onActionChange() }} /> :
            <p className="text-sm text-muted-foreground">{summary.disponibles ? 'No hay participantes que puedan recibir cupos.' : 'Sin cupos libres para ceder.'}</p>}
        </AccordionContent>
      </AccordionItem>}
      {transfers.length > 0 && <AccordionItem value="history" className="rounded-lg border border-foreground/10">
        <AccordionTrigger><HistoryIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />Cesiones de cupos ({transfers.length})</AccordionTrigger>
        <AccordionContent className="flex flex-col gap-3">
          <TransfersByPerson transfers={transfers.filter(({ destino_id }) => destino_id === profile.id)} profiles={profilesById}
            direction="received" busy={busy} onAnnul={canEdit ? onAnnul : undefined} />
          <TransfersByPerson transfers={transfers.filter(({ origen_id }) => origen_id === profile.id)} profiles={profilesById}
            direction="sent" busy={busy} onAnnul={canEdit ? onAnnul : undefined} />
        </AccordionContent>
      </AccordionItem>}
    </Accordion>}
    {transferredTo && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-event-transfer/25 p-3">
      <p className="text-sm">Cupos cedidos a <strong>{transferredTo.nombre_completo}</strong>.</p>
      <Button size="sm" variant="outline" className="min-h-11 md:min-h-9" onClick={() => onOpenParticipant(transferredTo.id)}>Gestionar sus extras <ArrowRightIcon data-icon="inline-end" /></Button>
    </div>}

    {(!action || action === 'history') && <div className="flex flex-col gap-2 border-t border-foreground/10 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{profile.inscrito && assignment ? assignment.nombre : 'Mesa familiar por asignar'}</p>
        {canView && profile.inscrito && assignment && <a className={buttonVariants({ size: 'sm', variant: 'outline', className: 'min-h-11 md:min-h-8' })} href={getPageHref('mesas', assignment.id)}>
          <LocateFixedIcon data-icon="inline-start" />Ver en el plano
        </a>}
      </div>
      {seatsByTable.size > 0 && <div className="flex flex-wrap items-center gap-1.5">
        {[...seatsByTable].map(([tableId, count]) => {
          const table = data.objetos.find(({ id }) => id === tableId)
          if (!table) return null
          const label = `${table.nombre} · ${count} ${count === 1 ? 'silla' : 'sillas'}`
          return canView && profile.inscrito ? <a key={tableId} className={buttonVariants({ size: 'sm', variant: 'outline', className: 'min-h-11 md:min-h-8' })} href={getPageHref('mesas', table.id)}>{label}</a> :
            <Badge key={tableId} variant="outline">{label}</Badge>
        })}
      </div>}
      {summary.extras_usados > seats.length && <p className="text-xs text-muted-foreground">{summary.extras_usados - seats.length} sin asiento asignado</p>}
    </div>}

  </div>
}

function TransfersByPerson({ transfers, profiles, direction, busy, onAnnul }: {
  transfers: MesaCesion[]; profiles: ReadonlyMap<string, Profile>; direction: 'received' | 'sent'; busy: boolean; onAnnul?: (id: string) => void
}) {
  if (!transfers.length) return null
  const byPerson = new Map<string, MesaCesion[]>()
  for (const transfer of transfers) {
    const personId = direction === 'received' ? transfer.origen_id : transfer.destino_id
    const movements = byPerson.get(personId)
    if (movements) movements.push(transfer)
    else byPerson.set(personId, [transfer])
  }
  return <div className="flex flex-col gap-1.5">
    <h4 className="text-xs font-medium text-muted-foreground">{direction === 'received' ? 'Recibidos de' : 'Cedidos a'}</h4>
    <ul className="divide-y rounded-lg border border-foreground/10 bg-background/35">{[...byPerson].map(([personId, movements]) => {
      const total = movements.reduce((sum, movement) => sum + (movement.anulada ? 0 : movement.cantidad), 0)
      return <li key={personId} className="flex flex-col gap-1 px-2.5 py-2">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <span className="min-w-0 font-medium">{profiles.get(personId)?.nombre_completo ?? 'Participante'}</span>
          <Badge variant="outline" className="tabular-nums">{total} {total === 1 ? 'cupo' : 'cupos'}</Badge>
        </div>
        {movements.map((movement) => <div key={movement.id} className="flex flex-wrap items-center justify-between gap-x-2">
          <span className="text-xs text-muted-foreground">{movements.length > 1 || movement.anulada ? `${movement.cantidad} · ` : ''}
            {new Date(movement.created_at).toLocaleDateString('es-PE', { timeZone: 'America/Lima' })}{movement.anulada && ' · Anulada'}
          </span>
          {!movement.anulada && onAnnul && <Button size="sm" variant="ghost" className="min-h-11 md:min-h-8" disabled={busy} onClick={() => onAnnul(movement.id)}>Anular</Button>}
        </div>)}
      </li>
    })}</ul>
  </div>
}

function EditExtraSeats({ summary, minimum, availableSeats, releasing, busy, onAction, onSaved }: {
  summary: MesaResumen; minimum: number; availableSeats?: number; releasing: boolean; busy: boolean; onAction: MesaAction; onSaved: () => void
}) {
  const [count, setCount] = useState(releasing ? minimum : summary.extras_usados)
  const [version] = useState(summary.version)
  const allowance = Math.min(summary.cupos_extra, MAX_EXTRAS)
  const maximum = Math.min(allowance, Math.max(summary.extras_usados, availableSeats ?? allowance))
  const changedElsewhere = version !== summary.version
  const canSave = !busy && !changedElsewhere && count >= minimum && count <= maximum && count !== summary.extras_usados
  return <form className="flex flex-col gap-3" onSubmit={async (event) => {
    event.preventDefault()
    if (!canSave) return
    const saved = await onAction(() => supabase.rpc('actualizar_mesa_evento', {
      p_perfil_id: summary.perfil_id, p_version: version, p_extras: count, p_notas: summary.notas,
    }), 'Extras actualizados')
    if (saved) onSaved()
  }}>
    <QuantityStepper value={count} min={minimum} max={maximum} onChange={setCount} disabled={busy || changedElsewhere} label="Extras que utilizará" />
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <p className="text-sm tabular-nums" aria-live="polite">
        {count === 0 ? 'Sin cargo por extras' : <>{count} × {formatMoney(EXTRA_PRICE)} = <strong>{formatMoney(count * EXTRA_PRICE)}</strong></>}
      </p>
      <div className="flex flex-wrap gap-2">
        {minimum === 0 && maximum > 0 && <Button type="button" size="sm" variant="outline" className="min-h-11 md:min-h-8" disabled={busy || changedElsewhere || count === 0} onClick={() => setCount(0)}>Dejar en 0</Button>}
        {maximum > 4 && !releasing && count !== maximum && <Button type="button" size="sm" variant="outline" className="min-h-11 md:min-h-8" disabled={busy || changedElsewhere} onClick={() => setCount(maximum)}>Usar {maximum}</Button>}
      </div>
    </div>
    {maximum < allowance && <p className="text-xs text-muted-foreground">Hay sillas compartidas para {maximum} extras en este momento.</p>}
    {minimum > 0 && <p className="text-xs text-muted-foreground">{minimum} {minimum === 1 ? 'extra protegido' : 'extras protegidos'} por abonos registrados.</p>}
    {changedElsewhere && <p role="status" className="text-sm text-muted-foreground">Los cupos cambiaron. Cierra y vuelve a abrir el formulario para ver los datos actuales.</p>}
    <Button type="submit" className="min-h-11 md:min-h-9" disabled={!canSave}><SaveIcon data-icon="inline-start" />{releasing ? 'Guardar y continuar' : 'Guardar extras'}</Button>
  </form>
}

function TransferExtraSeats({ profile, summary, recipients, summaries, busy, onAction, onSaved }: {
  profile: Profile; summary: MesaResumen; recipients: Profile[]; summaries: ReadonlyMap<string, MesaResumen>
  busy: boolean; onAction: MesaAction; onSaved: (recipient: Profile) => void
}) {
  const pickerId = useId()
  const [recipientId, setRecipientId] = useState('')
  const [count, setCount] = useState(1)
  const request = useRef<{ id: string; recipientId: string; count: number }>(null)
  const recipient = recipients.find(({ id }) => id === recipientId)
  const destination = recipient ? summaries.get(recipient.id) : undefined
  const maximum = Math.min(summary.disponibles, MAX_EXTRAS)
  const quantity = Math.min(count, maximum)
  const sourceAfter = summary.disponibles - quantity
  const canSave = !busy && Boolean(destination) && quantity === count && count > 0
  return <form className="flex flex-col gap-3" onSubmit={async (event) => {
    event.preventDefault()
    if (!canSave || !recipient) return
    if (request.current?.recipientId !== recipient.id || request.current.count !== count) {
      request.current = { id: crypto.randomUUID(), recipientId: recipient.id, count }
    }
    const { id } = request.current
    const saved = await onAction(() => supabase.rpc('ceder_cupos_mesa', {
      p_id: id, p_origen: profile.id, p_destino: recipient.id, p_cantidad: count,
    }), 'Cesión registrada')
    if (saved) onSaved(recipient)
  }}>
    <FieldGroup className="gap-3">
      <Field>
        <FieldLabel id={pickerId}>¿Quién recibe los cupos?</FieldLabel>
        <ParticipantPicker profiles={recipients} value={recipientId} onSelect={setRecipientId} disabled={busy}
          label="Buscar por nombre o código" labelledBy={pickerId} className="min-h-11 sm:w-full md:min-h-9" />
      </Field>
      <Field>
        <FieldLabel>Cantidad a ceder</FieldLabel>
        <QuantityStepper value={quantity} min={1} max={maximum} onChange={setCount} disabled={busy} label="Cantidad a ceder" />
        {maximum > 1 && <Button type="button" size="sm" variant="outline" className="min-h-11 w-fit self-end md:min-h-8" disabled={busy || count === maximum}
          onClick={() => setCount(maximum)}>{maximum === summary.disponibles ? 'Ceder todos' : 'Usar máximo'} ({maximum})</Button>}
      </Field>
    </FieldGroup>
    {destination && <div className="flex flex-col gap-1.5">
      <p className="text-xs text-muted-foreground">Cupos libres antes y después</p>
      <dl className="grid grid-cols-2 divide-x rounded-lg border bg-muted/25" aria-live="polite">
        <div className="min-w-0 p-2.5"><dt className="text-xs text-muted-foreground">{profile.nombre_completo}</dt><dd className="mt-1 text-sm font-medium tabular-nums">{summary.disponibles} → {sourceAfter}</dd></div>
        <div className="min-w-0 p-2.5"><dt className="text-xs text-muted-foreground">{recipient?.nombre_completo}</dt><dd className="mt-1 text-sm font-medium tabular-nums">{destination.disponibles} → {destination.disponibles + quantity}</dd></div>
      </dl>
    </div>}
    {quantity !== count && <p role="status" className="text-xs text-muted-foreground">Cambió la cantidad disponible. <Button type="button" size="sm" variant="outline" className="min-h-11 md:min-h-8" disabled={busy} onClick={() => setCount(quantity)}>Usar {quantity}</Button></p>}
    <p className="text-xs text-muted-foreground">La familia que recibe decide cuántos usar y paga {formatMoney(EXTRA_PRICE)} por cada extra que confirme.</p>
    <Button type="submit" className="min-h-11 md:min-h-9" disabled={!canSave}><ArrowRightLeftIcon data-icon="inline-start" />Confirmar cesión</Button>
  </form>
}
