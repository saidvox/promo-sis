import { useId, useState } from 'react'
import { LocateFixedIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { getPageHref } from '@/hooks/use-navigation'
import { useModulePermissions } from '@/hooks/use-permissions'
import { supabase } from '@/lib/supabase/client'
import type { MesaResumen } from '@/types/mesas.types'
import { useMesas } from '@/features/mesas/api/use-mesas'
import type { MesaAction } from '@/features/mesas/api/use-mesa-action'
import { QuantityStepper } from '@/features/mesas/components/quantity-stepper'
import type { MatrixData } from '../api/use-payments-matrix'
import { formatMoney } from '../utils/participant-totals'

const EXTRA_PRICE = 40
const MAX_EXTRAS = 20

export function ParticipantExtraSeats({ profile, busy, onAction }: {
  profile: MatrixData['perfilesInscritos'][number]
  busy: boolean
  onAction: MesaAction
}) {
  const { data, error, mutate } = useMesas()
  const { canEdit, canView } = useModulePermissions('mesas')
  if (error) return <div role="alert" className="flex flex-col items-start gap-2">
    <p>No se pudieron cargar los extras.</p>
    <Button variant="outline" size="sm" onClick={() => void mutate()}>Reintentar</Button>
  </div>
  if (!data) return <Skeleton className="h-28" aria-label="Cargando extras" />
  const summary = data.resumen.find(({ perfil_id }) => perfil_id === profile.id)
  if (!summary) return <p className="text-sm text-muted-foreground">Aún no hay extras disponibles para esta persona.</p>

  const assignment = data.objetos.find((object) => object.perfil_id === profile.id)
  const seats = data.asientos.filter((seat) => seat.perfil_id === profile.id)
  const seatsByTable = new Map<string, number>()
  for (const seat of seats) seatsByTable.set(seat.objeto_id, (seatsByTable.get(seat.objeto_id) ?? 0) + 1)

  return <div className="flex flex-col gap-4">
    {canEdit && profile.activo && <EditExtraSeats summary={summary} busy={busy} onAction={onAction} />}
    <div className="flex flex-col gap-2 border-t border-foreground/10 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{profile.inscrito && assignment ? assignment.nombre : 'Mesa familiar por asignar'}</p>
        {canView && profile.inscrito && assignment && <a className={buttonVariants({ size: 'sm', variant: 'outline', className: 'min-h-11 md:min-h-8' })} href={getPageHref('mesas', assignment.id)}>
          <LocateFixedIcon data-icon="inline-start" />Ver en el plano
        </a>}
      </div>
      {seatsByTable.size > 0 && <div className="flex flex-wrap gap-1.5">
        {[...seatsByTable].map(([tableId, count]) => {
          const table = data.objetos.find(({ id }) => id === tableId)
          if (!table) return null
          const label = `${table.nombre} · ${count} ${count === 1 ? 'silla' : 'sillas'}`
          return canView && profile.inscrito ? <a key={tableId} className={buttonVariants({ size: 'sm', variant: 'outline', className: 'min-h-11 md:min-h-8' })} href={getPageHref('mesas', table.id)}>{label}</a> :
            <Badge key={tableId} variant="outline">{label}</Badge>
        })}
      </div>}
      {summary.extras_usados > seats.length && <p className="text-xs text-muted-foreground">{summary.extras_usados - seats.length} sin asiento asignado</p>}
    </div>
  </div>
}

function EditExtraSeats({ summary, busy, onAction }: {
  summary: MesaResumen
  busy: boolean
  onAction: MesaAction
}) {
  const id = useId()
  const [draft, setDraft] = useState<{ value: string; version: number } | null>(null)
  const value = draft?.value ?? String(summary.extras_usados)
  const paidCents = Math.round((Number(summary.costo_extras) - Number(summary.saldo_extras)) * 100)
  const minimum = Math.max(0, Math.ceil(paidCents / (EXTRA_PRICE * 100)))
  const maximum = Math.max(MAX_EXTRAS, summary.extras_usados)
  const count = Number(value)
  const valid = /^\d+$/.test(value) && count >= minimum && count <= maximum
  const changed = draft !== null && draft.version !== summary.version
  const canSave = !busy && !changed && valid && count !== summary.extras_usados
  const amountError = value !== '' && !valid
  const quickSave = summary.extras_usados === 0 && value === '0' && !changed && minimum === 0

  const saveQuantity = async (quantity: number) => {
    if (busy || changed || quantity < minimum || quantity > maximum || quantity === summary.extras_usados) return
    const saved = await onAction(() => supabase.rpc('actualizar_mesa_evento', {
      p_perfil_id: summary.perfil_id, p_version: summary.version, p_extras: quantity, p_notas: summary.notas,
    }), 'Cantidad de extras actualizada')
    if (saved) setDraft(null)
  }

  return <form className="flex flex-col gap-3" aria-busy={busy} onSubmit={(event) => {
    event.preventDefault()
    if (canSave) void saveQuantity(count)
  }}>
    <Field data-invalid={amountError} className="items-center gap-2 text-center">
      <FieldLabel htmlFor={id}>Cantidad de extras</FieldLabel>
      <QuantityStepper id={id} value={value} fallback={summary.extras_usados} min={minimum} max={maximum}
        disabled={busy || changed} invalid={amountError} describedBy={id + '-range'}
        onChange={(next) => setDraft({ value: next, version: draft?.version ?? summary.version })} />
      {amountError
        ? <FieldError id={id + '-range'}>Ingresa un número entero de {minimum} a {maximum}.</FieldError>
        : <FieldDescription id={id + '-range'}>{minimum > 0
          ? `De ${minimum} a ${maximum}. El mínimo corresponde a los extras abonados.`
          : `Máximo ${maximum} extras.`}</FieldDescription>}
    </Field>
    {changed && <Button type="button" variant="outline" className="min-h-11" onClick={() => setDraft(null)}>Cargar cantidad actual</Button>}
    {valid && <div className="flex justify-between gap-2 rounded-lg bg-muted/30 px-3 py-2.5 text-sm tabular-nums" aria-live="polite">
      <span>Costo de extras</span><strong>{formatMoney(count * EXTRA_PRICE)}</strong>
    </div>}
    {quickSave ? <div className="grid grid-cols-2 gap-2" role="group" aria-label="Guardado rápido">
      <Button type="button" variant="outline" className="min-h-11 md:min-h-9" disabled={busy} onClick={() => void saveQuantity(1)}>Guardar 1 extra</Button>
      <Button type="button" variant="outline" className="min-h-11 md:min-h-9" disabled={busy} onClick={() => void saveQuantity(2)}>Guardar 2 extras</Button>
    </div> : <Button type="submit" className="min-h-11 md:min-h-9" disabled={!canSave}>{busy ? 'Guardando…' : 'Guardar extras'}</Button>}
  </form>
}
