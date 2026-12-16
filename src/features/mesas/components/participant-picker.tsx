import { useState } from 'react'
import { ChevronsUpDownIcon, LockKeyholeIcon, SearchIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import type { MatrixData } from '@/features/payments/api/use-payments-matrix'
import { comparePaymentPriority, type PaymentPriority } from '@/features/payments/utils/payment-order'
import { familyColor, isCommittee } from '../utils/salon-geometry'
import { sortParticipants } from '../utils/participant-order'
import { cn } from '@/lib/utils'

export function ParticipantPicker({ profiles, value, onSelect, disabled, label = 'Buscar participante…', labelledBy, className, details, paymentOrder, disabledIds = [] }: {
  profiles: MatrixData['perfilesInscritos']
  value?: string
  onSelect: (id: string) => void
  disabled?: boolean
  label?: string
  labelledBy?: string
  className?: string
  details?: Record<string, string>
  paymentOrder?: Readonly<Record<string, PaymentPriority>>
  disabledIds?: string[]
}) {
  const [open, setOpen] = useState(false)
  const selected = profiles.find((profile) => profile.id === value)
  const sorted = paymentOrder
    ? [...profiles].sort((a, b) => comparePaymentPriority(a, b, paymentOrder))
    : sortParticipants(profiles)
  const groups = paymentOrder
    ? [
      { title: 'Prioridad por pago', members: sorted.filter((profile) => paymentOrder[profile.id]?.rank != null) },
      { title: 'Sin puesto', members: sorted.filter((profile) => paymentOrder[profile.id]?.rank == null) },
    ]
    : [
      { title: 'Comité', members: sorted.filter((profile) => isCommittee(profile.rol)) },
      { title: 'Alumnos', members: sorted.filter((profile) => !isCommittee(profile.rol)) },
    ]
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="outline" disabled={disabled} className={cn('w-full justify-between sm:w-72', className)} role="combobox" aria-expanded={open} aria-label={selected?.nombre_completo ?? label} aria-labelledby={labelledBy} />}>
        <span className="flex min-w-0 items-center gap-2">
          <SearchIcon className="shrink-0 text-muted-foreground" />
          <span className="truncate">{selected?.nombre_completo ?? label}</span>
        </span>
        <ChevronsUpDownIcon className="shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-0">
        <Command label="Filtrar participantes">
          <CommandInput placeholder="Escribe nombre o código…" />
          <CommandList className="max-h-64">
            <CommandEmpty>No se encontraron participantes.</CommandEmpty>
            {groups.filter((group) => group.members.length > 0).map(({ title, members }) => <CommandGroup key={title} heading={title}>
              {members.map((profile) => (
                <CommandItem key={profile.id} value={`${profile.nombre_completo} ${profile.codigo_u}`}
                  keywords={[profile.nombre_completo.normalize('NFD').replace(/\p{Diacritic}/gu, '')]}
                  disabled={disabledIds.includes(profile.id)} data-checked={profile.id === value} onSelect={() => {
                  setOpen(false)
                  onSelect(profile.id)
                }}>
                  <span className="size-2 shrink-0 rounded-full" style={{ background: familyColor(profile.rol) }} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-xs font-medium">{profile.nombre_completo}</span>
                    <span className="text-[10px] text-muted-foreground">{profile.codigo_u} · {profile.rol ?? 'Alumno'}{details?.[profile.id] ? ' · ' + details[profile.id] : ''}</span>
                  </span>
                  {paymentOrder?.[profile.id]?.rank != null && <span className="shrink-0 text-xs font-medium tabular-nums" aria-label={'Puesto ' + paymentOrder[profile.id].rank}>#{paymentOrder[profile.id].rank}</span>}
                  {disabledIds.includes(profile.id) && <LockKeyholeIcon className="shrink-0 text-muted-foreground" aria-label="Elección protegida" />}
                </CommandItem>
              ))}
            </CommandGroup>)}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
