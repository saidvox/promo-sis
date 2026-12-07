import { useId, useRef, useState } from 'react'
import { ArrowRightLeftIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { refreshMesas } from '@/features/mesas/api/use-mesas'
import { supabase } from '@/lib/supabase/client'
import { formatMoney, type getParticipantTotals } from '../utils/participant-totals'

type Totals = ReturnType<typeof getParticipantTotals>

export function ApplyExtrasCredit({
  profileId, totals, onSaved, additional = false, canSave = true,
}: {
  profileId: string
  totals: Totals
  onSaved?: () => void
  additional?: boolean
  canSave?: boolean
}) {
  const id = useId()
  const appliedCents = Math.round(totals.extrasApplied * 100)
  const limitCents = Math.round(totals.extrasAssignable * 100)
  const max = (additional ? Math.max(0, limitCents - appliedCents) : limitCents) / 100
  const [amount, setAmount] = useState(() => additional ? max.toFixed(2) : String(totals.extrasApplied))
  const [saving, setSaving] = useState(false)
  const submitting = useRef(false)
  const value = Number(amount.replace(',', '.'))
  const valid = /^\d+(?:[.,]\d{1,2})?$/.test(amount) && value <= max && (!additional || value > 0)
  const target = additional ? (appliedCents + Math.round(value * 100)) / 100 : value
  const delta = valid ? Math.round(target * 100) - appliedCents : 0
  const extrasAfter = (Math.round(totals.extrasDebt * 100) - delta) / 100
  const refundAfter = (Math.round(totals.refundable * 100) - delta) / 100
  const canSubmit = canSave && valid && target !== totals.extrasAssigned

  return (
    <form className={additional ? 'flex flex-col gap-3' : 'flex flex-col gap-3 rounded-xl border p-3'} onSubmit={async (event) => {
      event.preventDefault()
      if (!canSubmit || submitting.current) return
      submitting.current = true
      setSaving(true)
      try {
        const { error } = await supabase.rpc('asignar_excedente_extras', {
          p_perfil_id: profileId, p_monto: target, p_anterior: totals.extrasAssigned,
        })
        if (error) throw error
        await refreshMesas()
        toast.success(additional ? 'Excedente aplicado a extras' : 'Asignación actualizada')
        onSaved?.()
      } catch (error) {
        toast.error(error && typeof error === 'object' && 'message' in error ? String(error.message) : 'No se pudo aplicar el excedente')
        await refreshMesas()
      } finally {
        setSaving(false)
        submitting.current = false
      }
    }}>
      <Field data-invalid={!valid}>
        <FieldLabel htmlFor={id}>{additional ? 'Importe a aplicar (S/)' : 'Excedente aplicado a extras (S/)'}</FieldLabel>
        <div className="flex flex-wrap gap-2">
          <Input id={id} inputMode="decimal" value={amount} className="w-28" disabled={saving}
            onChange={(event) => setAmount(event.target.value)} aria-invalid={!valid} aria-describedby={id + '-limit'} />
          <Button type="button" variant="outline" disabled={saving || max <= 0}
            onClick={() => setAmount(max.toFixed(2))}>Usar máximo</Button>
        </div>
        <FieldDescription id={id + '-limit'}>Hasta {formatMoney(max)}.{!additional && ' Ingresa 0 para retirar la asignación.'}</FieldDescription>
      </Field>
      {additional && <dl className="grid grid-cols-2 gap-2 tabular-nums" aria-live="polite">
        <div className="flex flex-col gap-1 rounded-lg border bg-muted/30 p-2.5">
          <dt className="text-xs text-muted-foreground">Extras pendientes</dt>
          <dd className="text-xs text-muted-foreground">Ahora {formatMoney(totals.extrasDebt)}</dd>
          <dd className="font-semibold text-event-extra">Quedan {formatMoney(extrasAfter)}</dd>
        </div>
        <div className="flex flex-col gap-1 rounded-lg border bg-muted/30 p-2.5">
          <dt className="text-xs text-muted-foreground">Por devolver</dt>
          <dd className="text-xs text-muted-foreground">Ahora {formatMoney(totals.refundable)}</dd>
          <dd className="font-semibold text-event-transfer">Quedan {formatMoney(refundAfter)}</dd>
        </div>
      </dl>}
      {!canSave && <p className="text-xs text-muted-foreground">La confirmación se habilitará al aplicar la actualización de Supabase.</p>}
      <Button type="submit" disabled={saving || !canSubmit}>
        <ArrowRightLeftIcon data-icon="inline-start" />{saving ? 'Guardando…' : additional ? 'Confirmar aplicación' : 'Guardar asignación'}
      </Button>
    </form>
  )
}
