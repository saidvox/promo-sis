import { useState } from 'react'
import { ArrowRightLeftIcon, LockKeyholeIcon, SaveIcon, UserRoundMinusIcon } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { comparePaymentPriority } from '@/features/payments/utils/payment-order'
import type { MatrixData } from '@/features/payments/api/use-payments-matrix'
import type { SalonObjeto } from '@/types/mesas.types'
import type { MesaAction } from './mesa-family-panel'
import { ParticipantPicker } from './participant-picker'
import { useMesaPermissions } from '../utils/mesa-permissions'

export function MesaAssignmentControl({ object, objects, profiles, paymentOrder, busy, onAction }: {
  object: SalonObjeto; objects: SalonObjeto[]; profiles: MatrixData['perfilesInscritos']; paymentOrder: MatrixData['paymentOrder']; busy: boolean; onAction: MesaAction
}) {
  const [chosen, setChosen] = useState(object.perfil_id ?? '')
  const { canManage } = useMesaPermissions()
  const locked = !canManage(object.perfil_id)
  const current = profiles.find((profile) => profile.id === object.perfil_id)
  const otherTable = objects.find((item) => item.perfil_id === chosen && item.id !== object.id)
  const details = Object.fromEntries(objects.filter((item) => item.perfil_id).map((item) => [item.perfil_id!, item.nombre]))
  const eligible = profiles.filter((profile) => profile.activo && profile.inscrito)
  const unassigned = eligible.filter((profile) => !details[profile.id] && paymentOrder[profile.id]?.rank != null)
    .sort((a, b) => comparePaymentPriority(a, b, paymentOrder))
  const next = unassigned[0]
  const nextRank = next ? paymentOrder[next.id].rank : null
  const tied = unassigned.filter((profile) => paymentOrder[profile.id].rank === nextRank)
  const chosenRank = paymentOrder[chosen]?.rank
  const changed = chosen !== (object.perfil_id ?? '')
  return <div className="flex flex-col gap-3">
    {!current && next && nextRank != null && <div className="flex flex-col gap-1.5 rounded-lg border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="text-xs font-medium text-muted-foreground">Siguiente sin mesa</span>
        <Badge variant="secondary">Puesto {nextRank}</Badge>
      </div>
      <p className="text-sm font-medium">{tied.length === 1 ? next.nombre_completo : tied.length + ' familias comparten este puesto'}</p>
    </div>}
    <Field>
      <FieldLabel>Graduado y familia</FieldLabel>
      <ParticipantPicker profiles={eligible} value={chosen} onSelect={setChosen} details={details} paymentOrder={paymentOrder} disabledIds={profiles.filter((profile) => !canManage(profile.id)).map((profile) => profile.id)} label={'Elegir familia para ' + object.nombre} className="sm:w-full" disabled={busy || locked} />
    </Field>
    {changed && chosenRank != null && <Badge variant="outline" className="w-fit">Puesto {chosenRank} en el orden de pago</Badge>}
    {changed && chosen && <p className="flex gap-2 text-xs text-muted-foreground"><ArrowRightLeftIcon className="mt-0.5 size-3.5 shrink-0" />{otherTable
      ? current ? `Se intercambiarán las familias de ${object.nombre} y ${otherTable.nombre}.` : `La familia pasará de ${otherTable.nombre} a ${object.nombre}; su mesa anterior quedará libre.`
      : current ? `${current.nombre_completo} quedará sin mesa. Sus pagos y extras se conservan.` : 'Esta familia ocupará los ocho asientos incluidos de la mesa.'}</p>}
    {locked && <p className="flex items-start gap-2 text-xs text-muted-foreground"><LockKeyholeIcon className="size-3.5 shrink-0" />Elección protegida: solo su titular o el owner puede cambiarla.</p>}
    <Button size="sm" disabled={busy || locked || !canManage(chosen) || !chosen || !changed} onClick={() => { void onAction(() => supabase.rpc('asignar_familia_mesa', { p_objeto: object.id, p_version: object.version, p_perfil_id: chosen }), 'Familia asignada a ' + object.nombre) }}><SaveIcon data-icon="inline-start" />{otherTable && current ? 'Intercambiar familias' : 'Asignar familia'}</Button>
    {object.perfil_id && <Button size="sm" variant="ghost" disabled={busy || locked} onClick={() => { void onAction(() => supabase.rpc('asignar_familia_mesa', { p_objeto: object.id, p_version: object.version, p_perfil_id: null }), 'Mesa disponible para asignar') }}><UserRoundMinusIcon data-icon="inline-start" />Dejar mesa libre</Button>}
  </div>
}
