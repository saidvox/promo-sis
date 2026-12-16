import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArmchairIcon, EyeIcon, RefreshCwIcon, UsersIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useNavigation } from '@/hooks/use-navigation'
import { cn } from '@/lib/utils'
import { useMesaPermissions } from '@/features/mesas/utils/mesa-permissions'
import { usePaymentsMatrix, type MatrixData } from '@/features/payments/api/use-payments-matrix'
import { refreshMesas, useMesas, type MesasData } from '@/features/mesas/api/use-mesas'
import { useMesaAction } from '@/features/mesas/api/use-mesa-action'
import { SalonCanvas } from '@/features/mesas/components/salon-canvas'
import { MesaDetailDrawer } from '@/features/mesas/components/mesa-detail-drawer'
import { sortParticipants } from '@/features/mesas/utils/participant-order'
import { activeSalonLayout } from '@/features/mesas/utils/active-salon-layout'
import type { SalonViewport, SalonFocus } from '@/features/mesas/utils/salon-geometry'

export function MesasPage() {
  const { detailId } = useNavigation()
  const { data, error, isLoading } = useMesas()
  const { data: matrix, error: matrixError } = usePaymentsMatrix(60_000)
  if (error || matrixError) return <div className="flex flex-col items-start gap-3 p-6" role="alert">
    <h1 className="text-lg font-semibold">No se pudo cargar Mesas</h1>
    <p className="text-sm text-muted-foreground">{error?.message ?? matrixError?.message}</p>
    <Button variant="outline" onClick={() => { void refreshMesas() }}><RefreshCwIcon data-icon="inline-start" />Reintentar</Button>
  </div>
  if (isLoading || !data || !matrix) return <div className="flex flex-col gap-4 p-6"><Skeleton className="h-14" /><Skeleton className="h-[70vh]" /></div>
  return <MesasWorkspace key={detailId} data={data} matrix={matrix} initialObjectId={detailId} />
}

function MesasWorkspace({ data, matrix, initialObjectId }: {
  data: MesasData; matrix: MatrixData; initialObjectId: string | null
}) {
  const { readOnly } = useMesaPermissions()
  const { busy, onAction } = useMesaAction()
  const profiles = useMemo(() => sortParticipants(matrix.perfilesInscritos.filter((profile) => profile.activo && profile.inscrito)), [matrix.perfilesInscritos])
  const visibleObjects = useMemo(() => activeSalonLayout(data.objetos, new Set(profiles.map(({ id }) => id)), data.asientos), [data.objetos, data.asientos, profiles])
  const initialId = visibleObjects.some(({ id }) => id === initialObjectId) ? initialObjectId : null
  const [selectedId, setSelectedId] = useState(initialId)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [focus, setFocus] = useState<SalonFocus | null>(initialId ? { id: initialId, request: 1 } : null)
  const [viewport, setViewport] = useState<SalonViewport>({ x: 20, y: 20, scale: 0.2 })
  const [fullscreen, setFullscreen] = useState(false)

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

  const handleFocused = useCallback(() => { setFocus(null); setDrawerOpen(true) }, [])
  const selected = visibleObjects.find((object) => object.id === selectedId)
  const extraTables = visibleObjects.filter((object) => object.tipo === 'mesa_extras').length
  const assignedFamilies = visibleObjects.filter((object) => object.tipo === 'mesa_familiar' && object.perfil_id).length

  const workspace = (
    <section data-mesas-fullscreen={fullscreen || undefined} className={cn(
      'flex min-h-0 min-w-0 flex-1 flex-col',
      fullscreen ? 'fixed inset-0 z-40 h-dvh w-screen overflow-hidden bg-background' : 'gap-3 p-4 sm:p-5'
    )}>
      {!fullscreen && <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">Plano del salón</h1>
          <p className="text-sm text-muted-foreground">Participantes activos e inscritos · 8 personas por mesa</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary"><UsersIcon />{assignedFamilies} / {profiles.length} familias ubicadas</Badge>
          <Badge variant="outline"><ArmchairIcon />{extraTables} mesas compartidas</Badge>
          {readOnly && <Badge variant="outline"><EyeIcon />Solo lectura</Badge>}
        </div>
      </header>}
      <div className={cn('flex min-h-0 flex-col', fullscreen ? 'flex-1' : 'h-[calc(100dvh-190px)] min-h-[420px] sm:min-h-[480px]')}>
        <SalonCanvas objects={visibleObjects} seats={data.asientos} guests={data.invitados} profiles={profiles} paymentOrder={matrix.paymentOrder} selectedId={selected?.id ?? null}
          onSelect={(id) => { setFocus(null); setSelectedId(id); setDrawerOpen(Boolean(id)) }}
          focus={focus} onFocused={handleFocused}
          viewport={viewport} setViewport={setViewport} expanded={fullscreen}
          busy={busy} onFullscreen={() => setFullscreen((value) => !value)} />
      </div>
    </section>
  )

  return <>
    {fullscreen ? createPortal(workspace, document.body) : workspace}
    <MesaDetailDrawer object={selected} open={drawerOpen} onOpenChange={setDrawerOpen}
      matrix={matrix} data={data} busy={busy} onAction={onAction} />
  </>
}
