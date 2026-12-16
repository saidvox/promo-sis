import { useId, useState } from 'react'
import { ArmchairIcon, ListFilterIcon, SaveIcon, SearchIcon, XIcon } from 'lucide-react'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useIsMobile } from '@/hooks/use-mobile'
import { supabase } from '@/lib/supabase/client'
import type { MesaInvitado } from '@/types/mesas.types'
import { useFamilyGuests, type FamilyGuestsData } from '../api/use-family-guests'
import { useMesaAction } from '../api/use-mesa-action'
import { useMesaPermissions } from '../utils/mesa-permissions'

const INCLUDED_SEATS = 8
const PAGE_SIZE = 10
const guestFilters = [{ value: 'all', label: 'Todos' }, { value: 'pending', label: 'Por completar' }] as const
type Profile = { id: string; nombre_completo: string }
type Guest = Pick<MesaInvitado, 'posicion' | 'nombres' | 'apellidos'>
type GuestGroup = 'family' | 'extras' | 'archived'
type GuestDraft = { version: number; changes: Map<number, Guest> }

const normalize = (value: string) => value.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
const hasFullName = (guest: Guest) => Boolean(guest.nombres.trim() && guest.apellidos.trim())
const guestLabel = (position: number) => position <= INCLUDED_SEATS ? `Asiento ${position}` : `Extra ${position - INCLUDED_SEATS}`

export function FamilyGuestsContent({ profile, open }: { profile: Profile; open: boolean }) {
  const { data, error, mutate } = useFamilyGuests(profile.id, open)
  if (!data && error) return <div className="flex flex-col items-start gap-2" role="alert">
    <p>No se pudieron cargar los invitados.</p><Button variant="outline" onClick={() => void mutate()}>Reintentar</Button>
  </div>
  if (!data) return <div className="flex flex-col gap-2" role="status" aria-label="Cargando invitados"><Skeleton className="h-11" /><Skeleton className="h-40" /></div>
  return <FamilyGuestsEditor key={profile.id} profile={profile} data={data} />
}

function FamilyGuestsEditor({ profile, data }: { profile: Profile; data: FamilyGuestsData }) {
  const { busy, onAction } = useMesaAction()
  const { readOnly } = useMesaPermissions()
  const [draft, setDraft] = useState<GuestDraft | null>(null)
  const [group, setGroup] = useState<GuestGroup>('family')
  const [expanded, setExpanded] = useState<number[]>([])
  const [search, setSearch] = useState('')
  const [pendingOnly, setPendingOnly] = useState(false)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const stored = new Map<number, Guest>(data.guests.map((guest) => [guest.posicion, guest]))
  const tables = new Map(data.objects.map((table) => [table.id, table.nombre]))
  const seatsByGuest = new Map(data.seats.map((seat) => [seat.invitado_posicion, seat]))
  const ownTable = data.objects.find((object) => object.perfil_id === profile.id)
  const lastActive = INCLUDED_SEATS + data.extras
  const changes = Array.from(draft?.changes.values() ?? [])
  const incomplete = changes.some((guest) => Boolean(guest.nombres.trim()) !== Boolean(guest.apellidos.trim()))
  const stale = Boolean(draft && draft.version !== data.version)
  const lostSeat = changes.some((guest) => guest.posicion > lastActive && !stored.has(guest.posicion))
  const getGuest = (position: number): Guest => draft?.changes.get(position) ?? stored.get(position) ?? { posicion: position, nombres: '', apellidos: '' }
  const family = Array.from({ length: INCLUDED_SEATS - 1 }, (_, i) => getGuest(i + 2))
  const extras = Array.from({ length: data.extras }, (_, i) => getGuest(INCLUDED_SEATS + 1 + i))
  const archived = Array.from(new Set([...stored.keys(), ...changes.map(({ posicion }) => posicion)]))
    .filter((position) => position > lastActive)
    .sort((a, b) => a - b)
    .map(getGuest)
  const groups = [
    { id: 'family', label: 'Familiares', guests: family },
    { id: 'extras', label: 'Extras', guests: extras },
    ...(archived.length ? [{ id: 'archived', label: 'Sin cupo', guests: archived }] as const : []),
  ] as const
  const activeGroup = group === 'archived' && !archived.length ? 'extras' : group
  const activeGuests = groups.find(({ id }) => id === activeGroup)?.guests ?? family
  const canFilter = activeGuests.length >= 8
  const query = canFilter ? normalize(search) : ''
  const filtered = activeGuests.filter((guest) => expanded.includes(guest.posicion) || (
    (!canFilter || !pendingOnly || !hasFullName(guest)) && normalize(`${guest.nombres} ${guest.apellidos} ${guestLabel(guest.posicion)}`).includes(query)
  ))
  const visible = filtered.slice(0, visibleCount)
  const resetList = () => { setExpanded([]); setSearch(''); setPendingOnly(false); setVisibleCount(PAGE_SIZE) }

  const change = (guest: Guest, field: 'nombres' | 'apellidos', value: string) => {
    const original = stored.get(guest.posicion)
    const updated = { ...guest, [field]: value }
    setDraft((current) => {
      const entries = new Map(current?.changes)
      if (updated.nombres === (original?.nombres ?? '') && updated.apellidos === (original?.apellidos ?? '')) entries.delete(guest.posicion)
      else entries.set(guest.posicion, updated)
      return entries.size ? { version: current?.version ?? data.version, changes: entries } : null
    })
  }

  return <form className="flex flex-col gap-3" onSubmit={async (event) => {
    event.preventDefault()
    if (busy || readOnly || !draft || incomplete || stale || lostSeat) return
    const saved = await onAction(() => supabase.rpc('guardar_invitados_mesa', {
      p_perfil_id: profile.id, p_version: draft.version, p_invitados: changes,
    }), 'Invitados guardados')
    if (saved) { setDraft(null); setExpanded([]) }
  }}>
    {ownTable && <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"><ArmchairIcon className="size-4" aria-hidden="true" />{ownTable.nombre}</span>}
    <Tabs value={activeGroup} className="min-w-0 flex-col gap-2.5" onValueChange={(value) => { setGroup(value as GuestGroup); resetList() }}>
      <TabsList aria-label="Grupos de invitados" className="flex h-auto w-full gap-0.5 bg-background/45">
        {groups.map(({ id, label, guests }) => <TabsTrigger key={id} value={id} className="min-h-11 min-w-0 flex-wrap gap-x-1 px-1 text-xs md:min-h-9 md:text-sm">
          {label}<span className="tabular-nums text-muted-foreground">{id === 'archived' ? guests.length : `${guests.filter(hasFullName).length}/${guests.length}`}</span>
        </TabsTrigger>)}
      </TabsList>
      <TabsContent key={activeGroup} value={activeGroup} className="flex flex-col gap-2.5 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-180">
            {canFilter && <InputGroup className="h-11 md:h-10">
              <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
              <InputGroupInput type="search" aria-label="Buscar invitado" placeholder="Buscar invitado" className="h-full" value={search}
                onChange={(event) => { setSearch(event.target.value); setExpanded([]); setVisibleCount(PAGE_SIZE) }} />
              <InputGroupAddon align="inline-end" className="h-full shrink-0 border-l p-0">
                <Select items={guestFilters} value={pendingOnly ? 'pending' : 'all'} onValueChange={(value) => {
                  setPendingOnly(value === 'pending'); setExpanded([]); setVisibleCount(PAGE_SIZE)
                }}>
                  <SelectTrigger aria-label="Filtrar invitados" data-filtered={pendingOnly || undefined}
                    className="min-h-[42px] rounded-l-none border-0 bg-transparent px-2.5 focus-visible:ring-inset data-[filtered=true]:text-event-transfer md:min-h-[38px] dark:bg-transparent">
                    <ListFilterIcon aria-hidden="true" /><SelectValue />
                  </SelectTrigger>
                  <SelectContent align="end" alignItemWithTrigger={false} className="motion-reduce:animate-none"><SelectGroup>{guestFilters.map((option) =>
                    <SelectItem className="min-h-10 md:min-h-8" key={option.value} value={option.value}>{option.label}</SelectItem>,
                  )}</SelectGroup></SelectContent>
                </Select>
              </InputGroupAddon>
            </InputGroup>}
            {visible.length === 0 ? <p role="status" className="rounded-lg border p-4 text-sm text-muted-foreground">
              {activeGuests.length ? 'No hay invitados para este filtro.' : 'Sin extras confirmados.'}
            </p> : <Accordion className="divide-y overflow-hidden rounded-lg border border-foreground/10 bg-background/30" value={expanded}
              onValueChange={(values) => setExpanded(values as number[])}>
              {visible.map((guest) => {
                const seat = seatsByGuest.get(guest.posicion)
                const location = seat ? `${tables.get(seat.objeto_id) ?? 'Mesa compartida'} · silla ${seat.posicion}` : undefined
                const row = <GuestRow guest={guest} location={location} />
                return <AccordionItem key={guest.posicion} value={guest.posicion} className="not-last:border-b-0">
                  {readOnly ? <div className="px-3 py-2.5">{row}</div> : <>
                    <AccordionTrigger className="min-h-12 rounded-none py-2.5 focus-visible:ring-inset">{row}</AccordionTrigger>
                    <AccordionContent><GuestNameFields guest={guest} disabled={busy || stale} onChange={(field, value) => change(guest, field, value)} /></AccordionContent>
                  </>}
                </AccordionItem>
              })}
            </Accordion>}
            {filtered.length > visibleCount && <Button type="button" variant="outline" className="min-h-11 w-full md:min-h-9" onClick={() => setVisibleCount(visibleCount + PAGE_SIZE)}>Mostrar más invitados</Button>}
      </TabsContent>
    </Tabs>
    {!readOnly && draft && <div className="sticky bottom-0 z-10 flex flex-col gap-2 rounded-lg border border-foreground/15 bg-popover p-2.5 shadow-md">
      {stale || lostSeat ? <>
        <FieldError>{stale ? 'La lista cambió en otra sesión.' : 'Un invitado perdió su cupo mientras editabas.'}</FieldError>
        <Button type="button" variant="outline" className="min-h-11 md:min-h-9" onClick={() => setDraft(null)}>Descartar cambios</Button>
      </> : <>
        {incomplete && <FieldError>Completa los nombres y apellidos pendientes.</FieldError>}
        <Button type="submit" className="min-h-11 md:min-h-9" disabled={busy || incomplete}><SaveIcon data-icon="inline-start" />{busy ? 'Guardando…' : 'Guardar nombres'}</Button>
      </>}
    </div>}
  </form>
}

function GuestRow({ guest, location }: { guest: Guest; location?: string }) {
  const name = [guest.nombres.trim(), guest.apellidos.trim()].filter(Boolean).join(' ')
  return <span className="flex min-w-0 flex-1 items-center gap-2.5">
    <span className="w-[4.5rem] shrink-0 text-xs text-muted-foreground tabular-nums">{guestLabel(guest.posicion)}</span>
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className={name ? 'break-words font-medium' : 'text-muted-foreground'}>{name || 'Sin nombre'}</span>
      {location && <span className="break-words text-xs text-muted-foreground">{location}</span>}
    </span>
    {name && !hasFullName(guest) && <Badge variant="outline" className="text-event-extra">Incompleto</Badge>}
  </span>
}

function GuestNameFields({ guest, disabled, onChange }: { guest: Guest; disabled: boolean; onChange: (field: 'nombres' | 'apellidos', value: string) => void }) {
  const id = useId()
  const hasFirst = Boolean(guest.nombres.trim())
  const hasLast = Boolean(guest.apellidos.trim())
  return <FieldGroup className="grid grid-cols-2 gap-2.5">
    <Field className="min-w-0 gap-1" data-invalid={hasLast && !hasFirst}>
      <FieldLabel htmlFor={id + '-first'} className="text-xs">Nombres</FieldLabel>
      <Input id={id + '-first'} className="h-11 md:h-9" value={guest.nombres} maxLength={100} autoComplete="off" disabled={disabled}
        aria-invalid={hasLast && !hasFirst} onChange={(event) => onChange('nombres', event.target.value)} />
    </Field>
    <Field className="min-w-0 gap-1" data-invalid={hasFirst && !hasLast}>
      <FieldLabel htmlFor={id + '-last'} className="text-xs">Apellidos</FieldLabel>
      <Input id={id + '-last'} className="h-11 md:h-9" value={guest.apellidos} maxLength={120} autoComplete="off" disabled={disabled}
        aria-invalid={hasFirst && !hasLast} onChange={(event) => onChange('apellidos', event.target.value)} />
    </Field>
  </FieldGroup>
}

export function FamilyGuestsDrawer({ profile, open, onOpenChange }: { profile: Profile; open: boolean; onOpenChange: (open: boolean) => void }) {
  const mobile = useIsMobile()
  return <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle={mobile} swipeDirection={mobile ? 'down' : 'right'}>
    <DrawerContent className="data-[swipe-axis=x]:sm:[--drawer-content-width:34rem] data-[swipe-axis=y]:[--drawer-content-max-height:92dvh]">
      <DrawerHeader className="relative gap-2 border-b p-5 pr-16">
        <DrawerTitle>Familia e invitados</DrawerTitle><DrawerDescription>{profile.nombre_completo}</DrawerDescription>
        <DrawerClose render={<Button variant="ghost" size="icon" className="absolute top-3 right-4 size-11 md:size-9" aria-label="Cerrar lista de invitados" />}><XIcon /></DrawerClose>
      </DrawerHeader>
      <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-4 sm:p-5"><FamilyGuestsContent profile={profile} open={open} /></div>
    </DrawerContent>
  </Drawer>
}
