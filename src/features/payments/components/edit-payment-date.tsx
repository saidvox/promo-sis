import { useEffect, useId, useRef, useState } from 'react'
import { TriangleAlertIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import { Field, FieldLabel } from '@/components/ui/field'
import type { MesaAction } from '@/features/mesas/api/use-mesa-action'
import { supabase } from '@/lib/supabase/client'
import { formatPaymentDate, toPaymentDay } from '../utils/payment-date'
import type { PaymentDateTarget } from '../utils/participant-history'

export function EditPaymentDate({ profileId, target, recordedDate, busy, onAction, onClose }: {
  profileId: string
  target: PaymentDateTarget
  recordedDate: string | null
  busy: boolean
  onAction: MesaAction
  onClose: () => void
}) {
  const id = useId()
  const today = toPaymentDay(new Date().toISOString()) ?? ''
  const [previousDay] = useState(() => toPaymentDay(recordedDate))
  const [day, setDay] = useState(previousDay ?? '')
  const [confirming, setConfirming] = useState(false)
  const confirmation = useRef<HTMLElement>(null)
  const reviewButton = useRef<HTMLButtonElement>(null)
  const returningToEditor = useRef(false)
  const canSave = Boolean(day && day !== previousDay && day <= today)

  useEffect(() => {
    if (confirming) {
      confirmation.current?.scrollIntoView({ block: 'nearest' })
      confirmation.current?.focus({ preventScroll: true })
    } else if (returningToEditor.current) {
      returningToEditor.current = false
      reviewButton.current?.focus()
    }
  }, [confirming])

  if (confirming) {
    return <section ref={confirmation} tabIndex={-1} aria-labelledby={id} aria-describedby={id + '-warning'}
      className="flex scroll-mb-4 flex-col gap-3 rounded-md outline-none">
      <h4 id={id} className="text-sm font-semibold">Confirmar cambio de fecha</h4>
      <dl className="grid grid-cols-2 divide-x overflow-hidden rounded-lg border bg-muted/25 tabular-nums">
        <div className="min-w-0 p-3">
          <dt className="text-xs text-muted-foreground">Fecha actual</dt>
          <dd className="mt-1 text-sm">{formatPaymentDate(previousDay)}</dd>
        </div>
        <div className="min-w-0 p-3">
          <dt className="text-xs text-muted-foreground">Nueva fecha</dt>
          <dd className="mt-1 text-sm font-semibold">{formatPaymentDate(day)}</dd>
        </div>
      </dl>
      <p id={id + '-warning'} className="flex items-start gap-2 rounded-lg border border-event-extra/25 bg-event-extra/5 p-3 text-sm text-foreground">
        <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-event-extra" aria-hidden="true" />
        <span>{target.type === 'extras'
          ? 'La fecha de este abono se actualizará en el historial.'
          : 'Cambiar esta fecha puede afectar la prioridad para elegir mesa.'}</span>
      </p>
      <div className="grid grid-cols-2 gap-2 md:flex md:justify-end">
        <Button type="button" variant="outline" className="min-h-11 md:min-h-9" disabled={busy}
          onClick={() => {
            returningToEditor.current = true
            setConfirming(false)
          }}>Volver</Button>
        <Button type="button" className="min-h-11 md:min-h-9" disabled={busy || !canSave} onClick={async () => {
          if (!canSave || busy) return
          const saved = await onAction(() => supabase.rpc('editar_fecha_abono', {
            p_tipo: target.type, p_id: target.id, p_perfil_id: profileId, p_fecha: day, p_fecha_anterior: previousDay,
          }), 'Fecha de abono actualizada')
          if (saved) onClose()
        }}>{busy ? 'Guardando…' : 'Guardar fecha'}</Button>
      </div>
    </section>
  }

  return <div className="flex flex-col gap-3">
    <Field>
      <FieldLabel htmlFor={id}>Fecha del abono</FieldLabel>
      <DatePicker id={id} date={day} onChange={setDay} maxDate={today} disabled={busy}
        allowClear={false} closeOnSelect displayFormat="dd/MM/yyyy" className="h-11 w-full md:h-9" />
    </Field>
    <div className="grid grid-cols-2 gap-2 md:flex md:justify-end">
      <Button type="button" variant="outline" className="min-h-11 md:min-h-9" disabled={busy} onClick={onClose}>Cancelar</Button>
      <Button ref={reviewButton} type="button" className="min-h-11 md:min-h-9" disabled={busy || !canSave}
        onClick={() => setConfirming(true)}>Revisar cambio</Button>
    </div>
  </div>
}
