import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArmchairIcon, RefreshCwIcon, UsersIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { useAuth } from '@/hooks/use-auth'
import { createMesaPermissions, MesaPermissionsContext } from '@/features/mesas/utils/mesa-permissions'
import { usePaymentsMatrix, type MatrixData } from '@/features/payments/api/use-payments-matrix'
import { comparePaymentPriority } from '@/features/payments/utils/payment-order'
import { formatMoney } from '@/features/payments/utils/participant-totals'
import { refreshMesas, useMesas, type MesasData } from '@/features/mesas/api/use-mesas'
import { SalonCanvas } from '@/features/mesas/components/salon-canvas'
import { MesaDetailDrawer } from '@/features/mesas/components/mesa-detail-drawer'
import { MesasParticipantsTable } from '@/features/mesas/components/mesas-participants-table'
import { sortParticipants } from '@/features/mesas/utils/participant-order'
import { activeSalonLayout } from '@/features/mesas/utils/active-salon-layout'
import type { MesaAction } from '@/features/mesas/components/mesa-family-panel'
import type { SalonViewport, SalonFocus } from '@/features/mesas/utils/salon-geometry'

const balanceOrders = [
  { value: 'priority', label: 'Pagaron primero' },
  { value: 'ranked', label: 'Solo con puesto' },
  { value: 'name', label: 'Por nombre' },
] as const
export function MesasPage() {
  const { data, error, isLoading, mutate } = useMesas()
  const { data: matrix, error: matrixError } = usePaymentsMatrix(60_000)
  if (error || matrixError) return <div className="flex flex-col items-start gap-3 p-6" role="alert">
    <h1 className="text-lg font-semibold">No se pudo cargar Mesas</h1>
    <p className="text-sm text-muted-foreground">{error?.message ?? matrixError?.message}</p>
    <Button variant="outline" onClick={() => { void refreshMesas() }}><RefreshCwIcon data-icon="inline-start" />Reintentar</Button>
  </div>
  if (isLoading || !data || !matrix) return <div className="flex flex-col gap-4 p-6"><Skeleton className="h-14" /><Skeleton className="h-[70vh]" /></div>
  return <MesasWorkspace data={data} matrix={matrix} onRefresh={() => mutate()} />
}

function MesasWorkspace({ data, matrix, onRefresh }: {
  data: MesasData; matrix: MatrixData; onRefresh: () => Promise<MesasData | undefined>
}) {
  const { session } = useAuth()
  const permissions = useMemo(() => createMesaPermissions(data.cuentas, session?.user.id), [data.cuentas, session?.user.id])
  const [view, setView] = useState('plano')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [focus, setFocus] = useState<SalonFocus | null>(null)
  const focusRequest = useRef(0)
  const [viewport, setViewport] = useState<SalonViewport>({ x: 20, y: 20, scale: 0.2 })
  const [busy, setBusy] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [balanceOrder, setBalanceOrder] = useState<typeof balanceOrders[number]['value']>('priority')
  const profiles = useMemo(() => sortParticipants(matrix.perfilesInscritos.filter((profile) => profile.activo && profile.inscrito)), [matrix.perfilesInscritos])
  const balanceProfiles = useMemo(() => {
    const visible = balanceOrder === 'ranked'
      ? profiles.filter((profile) => matrix.paymentOrder[profile.id]?.rank != null)
      : [...profiles]
    return visible.sort((a, b) => balanceOrder === 'name'
      ? a.nombre_completo.localeCompare(b.nombre_completo, 'es')
      : comparePaymentPriority(a, b, matrix.paymentOrder))
  }, [balanceOrder, matrix.paymentOrder, profiles])
  const visibleObjects = useMemo(() => {
    const ids = new Set(matrix.perfilesInscritos.filter(profile => profile.activo && profile.inscrito).map(profile => profile.id))
    return activeSalonLayout(data.objetos, ids, data.asientos)
  }, [data.objetos, data.asientos, matrix.perfilesInscritos])

  useEffect(() => {
    if (!fullscreen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [fullscreen])

  useEffect(() => {
    if (!fullscreen) return
    const exitOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !drawerOpen) setFullscreen(false)
    }
    document.addEventListener('keydown', exitOnEscape)
    return () => document.removeEventListener('keydown', exitOnEscape)
  }, [fullscreen, drawerOpen])

  const onAction: MesaAction = useCallback(async (operation, message) => {
    setBusy(true)
    try {
      const { error: operationError } = await operation()
      if (operationError) throw new Error(operationError.message)
      await refreshMesas()
      toast.success(message)
      return true
    } catch (actionError) {
      toast.error(actionError instanceof Error ? actionError.message : 'No se pudo guardar. Intenta actualizar los datos.')
      await onRefresh()
      return false
    } finally { setBusy(false) }
  }, [onRefresh])

  const handleFocused = useCallback(() => { setFocus(null); setDrawerOpen(true) }, [])

  const locateObject = (objectId: string) => {
    setDrawerOpen(false)
    setSelectedProfileId(null)
    setSelectedId(objectId)
    setView('plano')
    focusRequest.current++
    setFocus({ id: objectId, request: focusRequest.current })
  }

  const locateProfile = (profileId: string) => {
    const object = data.objetos.find((item) => item.perfil_id === profileId)
    if (!object || !visibleObjects.some(item => item.id === object.id)) return
    locateObject(object.id)
  }

  const openProfile = (profileId: string) => {
    const object = data.objetos.find((item) => item.perfil_id === profileId)
    setSelectedId(object?.id ?? null)
    setSelectedProfileId(object ? null : profileId)
    setDrawerOpen(true)
  }

  const selectedProfile = matrix.perfilesInscritos.find((profile) => profile.id === selectedProfileId)
  const selected = data.objetos.find((object) => object.id === selectedId) ?? (selectedProfile ? {
    id: 'profile-' + selectedProfile.id, perfil_id: selectedProfile.id, tipo: 'mesa_familiar' as const,
    nombre: 'Sin mesa asignada', x: 0, y: 0, ancho: 180, alto: 180, version: 0,
  } : undefined)
  const activeIds = new Set(matrix.perfilesInscritos.filter((profile) => profile.activo && profile.inscrito).map((profile) => profile.id))
  const summaries = data.resumen.filter((mesa) => activeIds.has(mesa.perfil_id))
  const extraTables = visibleObjects.filter((object) => object.tipo === 'mesa_extras').length
  const extraGuests = summaries.reduce((sum, mesa) => sum + mesa.extras_usados, 0)
  const extraDebt = summaries.reduce((sum, mesa) => sum + Number(mesa.saldo_extras), 0)
  const assignedProfiles = new Set(visibleObjects.flatMap((object) => object.tipo === 'mesa_familiar' && object.perfil_id ? [object.perfil_id] : []))
  const assignedFamilies = assignedProfiles.size

  const workspace = (
    <section data-mesas-fullscreen={fullscreen || undefined} className={cn(
      'flex min-h-0 min-w-0 flex-1 flex-col',
      fullscreen ? 'fixed inset-0 z-40 h-dvh w-screen overflow-hidden bg-background' : 'gap-3 p-4 sm:p-5'
    )}>
      {!fullscreen && <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">Distribución de mesas</h1>
          <p className="text-sm text-muted-foreground">Solo activos e inscritos · 8 personas por mesa · S/40 por adicional</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary"><UsersIcon />{assignedFamilies} / {activeIds.size} familias ubicadas</Badge>
          <Badge variant="outline"><ArmchairIcon />{extraTables} mesas compartidas</Badge>
          <Badge variant="outline" className="border-event-extra/25 text-event-extra">{extraGuests} extras · {formatMoney(extraDebt)} pendiente</Badge>
        </div>
      </header>}
      <div className={cn('flex shrink-0 flex-wrap items-center justify-between gap-3', fullscreen && 'border-b px-3 py-2')}>
        <div className="flex flex-wrap items-center gap-3">
          {fullscreen && <span className="hidden items-center gap-2 text-sm font-semibold lg:flex"><ArmchairIcon className="size-4" />Mesas</span>}
          <Tabs value={view} onValueChange={(value) => setView(String(value))}>
            <TabsList><TabsTrigger value="plano">Plano del salón</TabsTrigger><TabsTrigger value="lista" aria-label="Participantes y saldos"><span className="sm:hidden">Saldos</span><span className="hidden sm:inline">Participantes y saldos</span></TabsTrigger></TabsList>
          </Tabs>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {view === 'lista' && (
            <Select items={balanceOrders} value={balanceOrder} onValueChange={(value) => { if (value) setBalanceOrder(value) }}>
              <SelectTrigger aria-label="Ordenar participantes de Mesas"><SelectValue /></SelectTrigger>
              <SelectContent><SelectGroup>{balanceOrders.map((option) =>
                <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>,
              )}</SelectGroup></SelectContent>
            </Select>
          )}
          {fullscreen && view !== 'plano' && <Button variant="ghost" size="icon-sm" onClick={() => setFullscreen(false)} aria-label="Salir de pantalla completa"><XIcon /></Button>}
        </div>
      </div>
      {view === 'plano' ? (
        <div className={cn('flex min-h-0 flex-col', fullscreen ? 'flex-1' : 'h-[calc(100dvh-230px)] min-h-[420px] sm:min-h-[480px]')}>
          <SalonCanvas objects={visibleObjects} seats={data.asientos} guests={data.invitados} profiles={profiles} paymentOrder={matrix.paymentOrder} selectedId={selected?.id ?? null}
            onSelect={(id) => { setSelectedProfileId(null); setSelectedId(id); setDrawerOpen(Boolean(id)) }}
            focus={focus} onFocused={handleFocused}
            viewport={viewport} setViewport={setViewport} expanded={fullscreen}
            busy={busy}
            onFullscreen={() => setFullscreen((value) => !value)} />
        </div>
      ) : (
        <div className={cn('flex min-h-0 flex-col gap-3', fullscreen ? 'flex-1 overflow-hidden p-3' : '')}>
          <MesasParticipantsTable profiles={balanceProfiles} matrix={matrix} summaries={data.resumen}
            assignedProfiles={assignedProfiles} sortedByPayment={balanceOrder !== 'name'} onDetail={openProfile} onLocate={locateProfile} />
        </div>
      )}
    </section>
  )

  return <MesaPermissionsContext.Provider value={permissions}>
    {fullscreen ? createPortal(workspace, document.body) : workspace}
    <MesaDetailDrawer object={selected} open={drawerOpen} onOpenChange={setDrawerOpen}
      matrix={matrix} data={data} busy={busy} onAction={onAction} onLocateObject={locateObject} />
  </MesaPermissionsContext.Provider>
}
