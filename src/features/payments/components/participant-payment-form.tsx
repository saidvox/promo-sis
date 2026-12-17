import { useId, useRef, useState } from 'react'
import { BanknoteIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { MesaAction } from '@/features/mesas/api/use-mesa-action'
import { registerParticipantPayment } from '../api/register-participant-payment'
import { formatMoney } from '../utils/participant-totals'
import { PaymentVoucherField } from './payment-voucher-field'

const methods = ['Efectivo', 'Yape', 'Plin', 'Transferencia']
const scopes = [
  { value: 'combined', label: 'Promoción y extras' },
  { value: 'promotion', label: 'Solo promoción' },
  { value: 'extras', label: 'Solo extras' },
] as const
type Scope = typeof scopes[number]['value']
const limaDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima' })

export function ParticipantPaymentForm({ profileId, promotionDebt, extrasDebt, canRecordPromotion, canRecordExtras, busy, onAction, onSaved }: {
  profileId: string; promotionDebt: number; extrasDebt: number; canRecordPromotion: boolean; canRecordExtras: boolean
  busy: boolean; onAction: MesaAction; onSaved: () => void
}) {
  const fieldId = useId()
  const promotionDue = Math.round(promotionDebt * 100)
  const extrasDue = Math.round(extrasDebt * 100)
  const [requestedScope, setScope] = useState<Scope>('combined')
  const canChoose = canRecordPromotion && canRecordExtras
  const scope = canChoose ? requestedScope : canRecordPromotion ? 'promotion' : 'extras'
  const promotionLimit = canRecordPromotion && scope !== 'extras' ? promotionDue : 0
  const extraLimit = canRecordExtras && scope !== 'promotion' ? extrasDue : 0
  const max = promotionLimit + extraLimit
  const [enteredAmount, setAmount] = useState<string | null>(null)
  const amount = enteredAmount ?? (max / 100).toFixed(2)
  const [date, setDate] = useState(() => limaDate.format(new Date()))
  const [method, setMethod] = useState(methods[0])
  const [reference, setReference] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [fileBlocked, setFileBlocked] = useState(false)
  const request = useRef<{ id: string; fields: string; file: File | null }>(null)
  const today = limaDate.format(new Date())
  const cents = Math.round(Number(amount.replace(',', '.')) * 100)
  const validAmount = /^\d+(?:[.,]\d{1,2})?$/.test(amount) && Number.isSafeInteger(cents) && cents > 0 && cents <= max
  const amountError = amount !== '' && !validAmount
    ? (cents > max ? `El saldo disponible es ${formatMoney(max / 100)}.` : 'Ingresa un importe positivo con hasta dos decimales.')
    : null
  const promotion = validAmount ? Math.min(cents, promotionLimit) : 0
  const extras = validAmount ? cents - promotion : 0
  const voucherRequired = extras > 0 || (scope === 'extras' && extraLimit > 0)
  const remaining = promotionDue - promotion + extrasDue - extras
  const canSave = validAmount && !fileBlocked && (!voucherRequired || file !== null) && (!promotion || Boolean(date && date <= today))

  return <form className="flex flex-col gap-4 border-t border-foreground/10 p-3" onSubmit={async (event) => {
    event.preventDefault()
    if (!canSave || busy) return
    setAmount(amount)
    const cleanReference = reference.trim()
    const fields = JSON.stringify([promotion, extras, promotion ? date : null, extras ? method : null, cleanReference])
    if (request.current?.fields !== fields || request.current.file !== file) {
      request.current = { id: crypto.randomUUID(), fields, file }
    }
    const { id } = request.current
    const saved = await onAction(() => registerParticipantPayment({
      id, profileId, promotion: promotion / 100, extras: extras / 100, date, method, reference: cleanReference, file,
    }), 'Pago registrado')
    if (saved) onSaved()
  }}>
    <FieldGroup className="gap-3">
      {canChoose && <Field>
        <FieldLabel id={fieldId + '-scope'}>Aplicar a</FieldLabel>
        <Select items={scopes} value={scope} disabled={busy} onValueChange={(value) => { if (value) setScope(value) }}>
          <SelectTrigger className="min-h-11 w-full md:min-h-9" aria-labelledby={fieldId + '-scope'}><SelectValue /></SelectTrigger>
          <SelectContent alignItemWithTrigger={false} className="motion-reduce:animate-none"><SelectGroup>{scopes.map((item) => <SelectItem className="min-h-10 md:min-h-8" key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
      </Field>}
      <Field>
        <FieldLabel htmlFor={fieldId + '-amount'}>Importe depositado (S/)</FieldLabel>
        <Input id={fieldId + '-amount'} className="h-11 tabular-nums" required value={amount} inputMode="decimal" autoComplete="off" disabled={busy}
          onChange={(event) => setAmount(event.target.value)} aria-invalid={Boolean(amountError)} aria-describedby={fieldId + '-limit'} />
        <div className="flex flex-wrap items-center justify-between gap-x-1">
          {amountError ? <FieldError id={fieldId + '-limit'}>{amountError}</FieldError> : <FieldDescription id={fieldId + '-limit'}>Disponible {formatMoney(max / 100)}</FieldDescription>}
          <Button type="button" size="sm" variant="ghost" className="min-h-11 px-1.5 md:min-h-8" disabled={busy || max <= 0} onClick={() => setAmount(null)}>Usar saldo completo</Button>
        </div>
      </Field>
    </FieldGroup>

    {validAmount && <dl className="flex flex-col gap-2 rounded-lg border border-foreground/10 bg-background/55 p-3 text-sm tabular-nums" aria-live="polite">
      {promotion > 0 && <div className="flex justify-between gap-2"><dt>A promoción</dt><dd>{formatMoney(promotion / 100)}</dd></div>}
      {extras > 0 && <div className="flex justify-between gap-2"><dt>A extras</dt><dd>{formatMoney(extras / 100)}</dd></div>}
      <div className="flex justify-between gap-2 border-t border-foreground/10 pt-2 font-semibold"><dt>Saldo después del pago</dt><dd className={remaining ? 'whitespace-nowrap text-event-extra' : 'whitespace-nowrap text-event-paid'}>{formatMoney(remaining / 100)}</dd></div>
    </dl>}
    {validAmount && scope === 'combined' && extras === 0 && extrasDue > 0 && <p className="text-xs text-muted-foreground">El abono cubre primero el saldo de promoción.</p>}

    <FieldGroup className="gap-3">
      {(promotionLimit > 0 || extraLimit > 0) && <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.25rem),1fr))] gap-3">
        {promotionLimit > 0 && <Field><FieldLabel htmlFor={fieldId + '-date'}>Fecha del abono</FieldLabel>
          <DatePicker id={fieldId + '-date'} date={date} maxDate={today} displayFormat="dd/MM/yyyy" allowClear={false} closeOnSelect disabled={busy}
            className="h-11 tabular-nums md:h-9" onChange={setDate} />
        </Field>}
        {extraLimit > 0 && <Field>
          <FieldLabel id={fieldId + '-method'}>Método para extras</FieldLabel>
          <Select value={method} onValueChange={(value) => { if (value) setMethod(value) }} disabled={busy}>
            <SelectTrigger className="min-h-11 w-full md:min-h-9" aria-labelledby={fieldId + '-method'}><SelectValue /></SelectTrigger>
            <SelectContent alignItemWithTrigger={false} className="motion-reduce:animate-none"><SelectGroup>{methods.map((item) => <SelectItem className="min-h-10 md:min-h-8" key={item} value={item}>{item}</SelectItem>)}</SelectGroup></SelectContent>
          </Select>
        </Field>}
      </div>}
      <Field>
        <FieldLabel htmlFor={fieldId + '-reference'}>Referencia (opcional)</FieldLabel>
        <Input id={fieldId + '-reference'} className="h-11 md:h-9" value={reference} onChange={(event) => setReference(event.target.value)} maxLength={200} disabled={busy} />
      </Field>
      <PaymentVoucherField required={voucherRequired} disabled={busy} onChange={(value, blocked) => { setFile(value); setFileBlocked(blocked) }} />
    </FieldGroup>
    <div className="grid gap-2">
      <p id={fieldId + '-annulment'} className="text-xs text-muted-foreground">Podrás anular este pago hasta la medianoche de hoy (hora de Perú).</p>
      <Button type="submit" className="min-h-11 md:min-h-9" disabled={busy || !canSave} aria-describedby={fieldId + '-annulment'}>
        <BanknoteIcon data-icon="inline-start" />{busy ? 'Guardando…' : 'Guardar pago'}
      </Button>
    </div>
  </form>
}
