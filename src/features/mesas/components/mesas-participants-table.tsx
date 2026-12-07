import { CheckCircle2Icon, Clock3Icon, EyeIcon, LocateFixedIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { MatrixData } from '@/features/payments/api/use-payments-matrix'
import { formatMoney, getParticipantTotals } from '@/features/payments/utils/participant-totals'
import { formatPaymentDate } from '@/features/payments/utils/payment-date'
import type { MesaResumen } from '@/types/mesas.types'
import { familyColor, isCommittee } from '../utils/salon-geometry'
import { getRoleColor } from '@/features/students/utils/get-role-color'

export function MesasParticipantsTable({ profiles, matrix, summaries, assignedProfiles, sortedByPayment, onDetail, onLocate }: {
  profiles: MatrixData['perfilesInscritos']
  matrix: MatrixData
  summaries: MesaResumen[]
  assignedProfiles: ReadonlySet<string>
  sortedByPayment: boolean
  onDetail: (id: string) => void
  onLocate: (id: string) => void
}) {
  const mesaMap = new Map(summaries.map((item) => [item.perfil_id, item]))
  return <div className="min-h-0 min-w-0 flex-1 overflow-auto rounded-xl border">
    <Table aria-label="Participantes y saldos">
      <TableHeader><TableRow>
        <TableHead className="pl-3">Participante</TableHead>
        <TableHead className="hidden lg:table-cell" aria-sort={sortedByPayment ? 'ascending' : undefined}>Prioridad</TableHead>
        <TableHead className="hidden md:table-cell">Promoción</TableHead>
        <TableHead className="hidden md:table-cell">Extras</TableHead>
        <TableHead className="hidden text-right md:table-cell">Total abonado</TableHead>
        <TableHead className="hidden text-right md:table-cell">Saldo</TableHead>
        <TableHead className="w-px pr-3 text-right">Acciones</TableHead>
      </TableRow></TableHeader>
      <TableBody>
        {profiles.length === 0 && <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
          No hay participantes para este filtro.
        </TableCell></TableRow>}
        {profiles.map((profile) => {
          const totals = getParticipantTotals(matrix, profile.id)
          const priority = matrix.paymentOrder[profile.id]
          const mesa = mesaMap.get(profile.id)
          return <TableRow key={profile.id}>
            <TableCell className="pl-3 whitespace-normal">
              <div className="flex items-start gap-2">
                <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: familyColor(profile.rol) }} />
                <div className="min-w-0">
                  <Button variant="link" className="h-auto p-0 text-left whitespace-normal" onClick={() => onDetail(profile.id)}>{profile.nombre_completo}</Button>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {profile.codigo_u}
                    {priority.rank != null && <Badge variant="secondary" className="lg:hidden">Puesto {priority.rank}</Badge>}
                    {isCommittee(profile.rol) && <Badge className={getRoleColor(profile.rol)}>{profile.rol}</Badge>}
                  </div>
                  <div className="mt-1 flex flex-col gap-1 md:hidden">
                    <p className="text-xs tabular-nums">Abonó <strong>{formatMoney(totals.totalPaid)}</strong></p>
                    <MesaBalance totals={totals} />
                  </div>
                </div>
              </div>
            </TableCell>
            <TableCell className="hidden lg:table-cell">
              {priority.rank != null ? <>
                <Badge variant="secondary">Puesto {priority.rank}</Badge>
                <span className="mt-0.5 block text-xs text-muted-foreground">{formatPaymentDate(priority.completedOn, priority.completedSecond)}</span>
              </> : <span className="text-xs text-muted-foreground">Sin puesto</span>}
            </TableCell>
            <TableCell className="hidden tabular-nums md:table-cell">
              {formatMoney(totals.promotionPaid)}
              <span className="block text-xs text-muted-foreground">de {formatMoney(totals.promotionExpected)}</span>
            </TableCell>
            <TableCell className="hidden tabular-nums md:table-cell">
              {totals.extrasExpected > 0 ? <>
                <span className="font-medium">{mesa?.extras_usados} {mesa?.extras_usados === 1 ? 'extra' : 'extras'}</span>
                <span className="block text-xs text-muted-foreground">{formatMoney(totals.extrasPaid)} de {formatMoney(totals.extrasExpected)}</span>
              </> : <span className="text-xs text-muted-foreground">Sin extras</span>}
            </TableCell>
            <TableCell className="hidden text-right font-semibold tabular-nums md:table-cell">{formatMoney(totals.totalPaid)}</TableCell>
            <TableCell className="hidden text-right md:table-cell"><MesaBalance totals={totals} /></TableCell>
            <TableCell className="pr-3">
              <div className="flex items-center justify-end gap-1.5">
                <Button variant="outline" size="sm" className="min-w-8 px-1.5 sm:px-2.5" aria-haspopup="dialog"
                  aria-label={'Ver detalle de ' + profile.nombre_completo} onClick={() => onDetail(profile.id)}>
                  <EyeIcon data-icon="inline-start" /><span className="hidden sm:inline">Ver detalle</span>
                </Button>
                {assignedProfiles.has(profile.id) && <Button variant="ghost" size="icon-sm"
                  aria-label={'Localizar mesa de ' + profile.nombre_completo} title="Ver mesa" onClick={() => onLocate(profile.id)}><LocateFixedIcon /></Button>}
              </div>
            </TableCell>
          </TableRow>
        })}
      </TableBody>
    </Table>
  </div>
}

function MesaBalance({ totals }: { totals: ReturnType<typeof getParticipantTotals> }) {
  return <div className="flex flex-wrap gap-1 md:justify-end">
    {totals.totalDebt > 0 && <Badge variant="outline" className="border-event-extra/25 text-event-extra"><Clock3Icon />Falta {formatMoney(totals.totalDebt)}</Badge>}
    {totals.refundable > 0 && <Badge variant="outline" className="text-event-transfer">Por devolver {formatMoney(totals.refundable)}</Badge>}
    {totals.totalDebt === 0 && totals.refundable === 0 && <Badge variant="outline" className="border-event-paid/25 text-event-paid"><CheckCircle2Icon />Pagado</Badge>}
  </div>
}
