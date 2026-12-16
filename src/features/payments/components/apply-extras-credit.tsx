import { ArrowRightLeftIcon } from 'lucide-react'
import { AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import type { MesaAction } from '@/features/mesas/api/use-mesa-action'
import { supabase } from '@/lib/supabase/client'
import { formatMoney, type getParticipantTotals } from '../utils/participant-totals'

export function ApplyExtrasCredit({ profileId, totals, busy, onAction, onSaved }: {
  profileId: string
  totals: ReturnType<typeof getParticipantTotals>
  busy: boolean
  onAction: MesaAction
  onSaved: () => void
}) {
  const targetCents = Math.round(totals.extrasAssignable * 100)
  const amountCents = targetCents - Math.round(totals.extrasApplied * 100)
  if (amountCents <= 0) return null

  const extrasAfter = (Math.round(totals.extrasDebt * 100) - amountCents) / 100
  const refundAfter = (Math.round(totals.refundable * 100) - amountCents) / 100

  return <AccordionItem value="credit" className="rounded-lg border border-foreground/15 bg-background/35">
    <AccordionTrigger>
      <ArrowRightLeftIcon className="size-4 shrink-0 text-event-transfer" aria-hidden="true" />
      Aplicar saldo a extras
    </AccordionTrigger>
    <AccordionContent className="flex flex-col gap-2.5">
      <p className="text-xs text-muted-foreground">Después de aplicar el saldo</p>
      <dl className="flex flex-col gap-1.5 rounded-lg border bg-muted/25 p-2.5 tabular-nums">
        <div className="flex justify-between gap-2"><dt>Extras pendientes</dt><dd className="font-semibold">{formatMoney(extrasAfter)}</dd></div>
        <div className="flex justify-between gap-2"><dt>Por devolver</dt><dd className="font-semibold text-event-transfer">{formatMoney(refundAfter)}</dd></div>
      </dl>
      <Button type="button" className="min-h-11 w-full md:min-h-9" disabled={busy} onClick={async () => {
        const saved = await onAction(() => supabase.rpc('asignar_excedente_extras', {
          p_perfil_id: profileId, p_monto: targetCents / 100, p_anterior: totals.extrasAssigned,
        }), 'Saldo aplicado a extras')
        if (saved) onSaved()
      }}>
        Aplicar {formatMoney(amountCents / 100)}
      </Button>
    </AccordionContent>
  </AccordionItem>
}
