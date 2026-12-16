import { useId, useRef, useState } from 'react'
import { Undo2Icon } from 'lucide-react'
import { useSWRConfig } from 'swr'
import { AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { MesaAction } from '@/features/mesas/api/use-mesa-action'
import { supabase } from '@/lib/supabase/client'
import { toPaymentDay } from '../utils/payment-date'
import { formatMoney } from '../utils/participant-totals'

type RefundProps = {
  profileId: string
  refundable: number
  busy: boolean
  onAction: MesaAction
  onSaved: () => void
}

export function RegisterSurplusRefund(props: RefundProps) {
  return <AccordionItem value="refund" className="rounded-lg border border-foreground/15 bg-background/35">
    <AccordionTrigger>
      <Undo2Icon className="size-4 shrink-0 text-event-transfer" aria-hidden="true" />
      Registrar devolución
    </AccordionTrigger>
    <AccordionContent>
      <RefundForm {...props} />
    </AccordionContent>
  </AccordionItem>
}

function RefundForm({ profileId, refundable, busy, onAction, onSaved }: RefundProps) {
  const id = useId()
  const today = toPaymentDay(new Date().toISOString()) ?? ''
  const [amount, setAmount] = useState(() => refundable.toFixed(2))
  const [date, setDate] = useState(today)
  const [reference, setReference] = useState('')
  const request = useRef<{ id: string; fields: string }>(null)
  const { mutate } = useSWRConfig()
  const max = Math.round(refundable * 100)
  const cents = Math.round(Number(amount.replace(',', '.')) * 100)
  const validAmount = /^\d+(?:[.,]\d{1,2})?$/.test(amount) && Number.isSafeInteger(cents) && cents > 0 && cents <= max
  const amountError = amount !== '' && !validAmount
    ? (cents > max ? 'El importe supera el saldo por devolver.' : 'Ingresa un importe positivo con hasta dos decimales.')
    : null

  return <form className="flex flex-col gap-3" onSubmit={async (event) => {
    event.preventDefault()
    if (busy || !validAmount || !date || date > today) return
    const cleanReference = reference.trim()
    const fields = JSON.stringify([cents, date, cleanReference])
    if (request.current?.fields !== fields) request.current = { id: crypto.randomUUID(), fields }
    const { id: refundId } = request.current
    const saved = await onAction(() => supabase.rpc('registrar_devolucion_excedente', {
      p_id: refundId, p_perfil_id: profileId, p_monto: cents / 100, p_fecha: date, p_referencia: cleanReference,
    }), 'Devolución registrada en Egresos')
    if (saved) {
      void mutate('api/expenses')
      onSaved()
    }
  }}>
    <p className="text-xs text-muted-foreground">Registra una devolución que ya realizaste.</p>
    <FieldGroup className="gap-3">
      <Field data-invalid={Boolean(amountError)}>
        <FieldLabel htmlFor={id + '-amount'}>Importe devuelto (S/)</FieldLabel>
        <Input id={id + '-amount'} inputMode="decimal" autoComplete="off" className="h-11 tabular-nums" value={amount}
          required disabled={busy} aria-invalid={Boolean(amountError)} aria-describedby={id + '-limit'}
          onChange={(event) => setAmount(event.target.value)} />
        {amountError ? <FieldError id={id + '-limit'}>{amountError}</FieldError> :
          <FieldDescription id={id + '-limit'}>Disponible {formatMoney(refundable)}</FieldDescription>}
      </Field>
      <Field>
        <FieldLabel htmlFor={id + '-date'}>Fecha de devolución</FieldLabel>
        <DatePicker id={id + '-date'} date={date} onChange={setDate} maxDate={today} allowClear={false}
          displayFormat="dd/MM/yyyy" closeOnSelect disabled={busy} className="h-11 tabular-nums md:h-9" />
      </Field>
      <Field>
        <FieldLabel htmlFor={id + '-reference'}>Referencia (opcional)</FieldLabel>
        <Input id={id + '-reference'} className="h-11 md:h-9" maxLength={200} value={reference} disabled={busy}
          onChange={(event) => setReference(event.target.value)} />
      </Field>
    </FieldGroup>
    {validAmount && <dl className="rounded-lg border bg-muted/25 p-2.5 tabular-nums" aria-live="polite">
      <div className="flex justify-between gap-2"><dt>Quedará por devolver</dt><dd className="font-semibold">{formatMoney((max - cents) / 100)}</dd></div>
    </dl>}
    <Button type="submit" disabled={busy || !validAmount || !date || date > today} className="min-h-11 md:min-h-9">
      {busy ? 'Registrando…' : validAmount ? 'Registrar devolución de ' + formatMoney(cents / 100) : 'Registrar devolución'}
    </Button>
  </form>
}
