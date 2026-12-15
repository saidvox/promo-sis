import { useState, lazy, Suspense } from 'react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Trash2Icon, PhoneIcon, ChevronLeftIcon, ChevronRightIcon, SearchIcon, UsersIcon } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { toast } from 'sonner'
import { useSWRConfig } from 'swr'
import { supabase } from '@/lib/supabase/client'
import { useStudents, type Perfil } from '@/features/students/api/use-students'
import { getRoleColor } from '@/features/students/utils/get-role-color'
import { recordAuditEvent } from '@/features/audit/api/audit-events'
import { toAuditJson } from '@/features/audit/utils/audit-format'
import { useModulePermissions } from '@/hooks/use-permissions'
const CreateParticipantDialog = lazy(() => import('./create-participant-dialog').then(m => ({ default: m.CreateParticipantDialog })))
const EditParticipantDialog = lazy(() => import('./edit-participant-dialog').then(m => ({ default: m.EditParticipantDialog })))
const FamilyGuestsDrawer = lazy(() => import('@/features/mesas/components/family-guests-drawer').then(m => ({ default: m.FamilyGuestsDrawer })))

const MOBILE_SKELETON_KEYS = ['mobile-participant-1', 'mobile-participant-2', 'mobile-participant-3', 'mobile-participant-4']
const TABLE_SKELETON_KEYS = ['table-participant-1', 'table-participant-2', 'table-participant-3', 'table-participant-4', 'table-participant-5']

function hasInscription(participant: Perfil) {
  const inscripciones = participant.inscripciones
  return Array.isArray(inscripciones) ? inscripciones.length > 0 : !!inscripciones
}

export function ParticipantsTable() {
  const { data, isLoading, error } = useStudents()
  const { mutate } = useSWRConfig()
  const [activeTab, setActiveTab] = useState<string>('todos')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [participantToDelete, setParticipantToDelete] = useState<Perfil | null>(null)
  const { canCreate, canEdit, canDelete } = useModulePermissions('students')
  const [isDeleting, setIsDeleting] = useState(false)
  const [guestProfile, setGuestProfile] = useState<Perfil | null>(null)
  const [guestsOpen, setGuestsOpen] = useState(false)

  if (error) {
    return (
      <div className="flex justify-center p-8 text-destructive">
        Error cargando participantes. Por favor intenta de nuevo.
      </div>
    )
  }

  // Derived current array based on activeTab and search
  const getFilteredData = () => {
    if (!data) return []
    
    let baseData = data.all
    if (activeTab === 'comite') baseData = data.staff
    if (activeTab === 'alumnos') baseData = data.students
    if (activeTab === 'activos') baseData = data.active
    if (activeTab === 'inactivos') baseData = data.inactive

    if (!searchQuery.trim()) return baseData

    const lowerQuery = searchQuery.toLowerCase().trim()
    return baseData.filter((p) => {
      const matchName = p.nombre_completo?.toLowerCase().includes(lowerQuery)
      const matchDni = p.dni?.includes(lowerQuery)
      const matchCodigo = p.codigo_u?.toLowerCase().includes(lowerQuery)
      return matchName || matchDni || matchCodigo
    })
  }
  
  const filteredData = getFilteredData()
  const ROWS_PER_PAGE = 10
  const totalPages = Math.max(1, Math.ceil(filteredData.length / ROWS_PER_PAGE))
  const safePage = Math.min(currentPage, totalPages)
  const startIndex = (safePage - 1) * ROWS_PER_PAGE
  const paginatedData = filteredData.slice(startIndex, startIndex + ROWS_PER_PAGE)

  const handleDelete = async () => {
    if (!participantToDelete) return
    
    setIsDeleting(true)
    try {
      const { error } = await supabase
        .from('perfiles')
        .delete()
        .eq('id', participantToDelete.id)

      if (error) throw error
      await recordAuditEvent({
        action: 'participant.deleted',
        entityType: 'perfil',
        entityId: participantToDelete.id,
        summary: `Elimino participante ${participantToDelete.nombre_completo}`,
        metadata: {
          codigo_u: participantToDelete.codigo_u,
          nombre_completo: participantToDelete.nombre_completo,
          rol: participantToDelete.rol,
        },
        beforeData: toAuditJson(participantToDelete),
      })
      
      toast.success('Participante eliminado correctamente')
      mutate('api/students')
      setParticipantToDelete(null)
    } catch (err: any) {
      console.error('Error eliminando participante:', err)
      toast.error(err.message || 'Error al eliminar')
    } finally {
      setIsDeleting(false)
    }
  }

  const getInscriptionBadge = (participant: Perfil) => {
    const isEnrolled = hasInscription(participant)
    return isEnrolled ? (
      <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 dark:text-emerald-400 text-xs">
        Inscrito
      </Badge>
    ) : (
      <Badge variant="outline" className="bg-muted text-muted-foreground border-border/50 text-xs">
        No Inscrito
      </Badge>
    )
  }

  return (
    <div className="space-y-4">
      {/* Toolbar: stacked on mobile, row on desktop */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center flex-1">
          <Tabs value={activeTab} onValueChange={(val) => { setActiveTab(val); setCurrentPage(1); }} className="w-full sm:w-auto">
            <TabsList className="grid w-full grid-cols-5 sm:w-[460px]">
              <TabsTrigger value="todos">Todos</TabsTrigger>
              <TabsTrigger value="comite">Comité</TabsTrigger>
              <TabsTrigger value="alumnos">Alumnos</TabsTrigger>
              <TabsTrigger value="activos">Activos</TabsTrigger>
              <TabsTrigger value="inactivos">Inactivos</TabsTrigger>
            </TabsList>
          </Tabs>
          
          <div className="relative w-full sm:max-w-[320px]">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Buscar por nombre, DNI o código..."
              className="pl-9 w-full bg-background"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
            />
          </div>
        </div>
        {canCreate && <CreateParticipantDialog className="w-full lg:w-auto" />}
      </div>

      {/* MOBILE Card View (hidden on sm+) */}
      <div className="block sm:hidden space-y-2">
        {isLoading ? (
          MOBILE_SKELETON_KEYS.map((key) => (
            <div key={key} className="rounded-xl border bg-card p-4 space-y-3">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-5 w-16" />
            </div>
          ))
        ) : filteredData.length === 0 ? (
          <div className="rounded-xl border bg-card p-8 text-center text-muted-foreground text-sm">
            No hay participantes registrados en esta categoría.
          </div>
        ) : (
          paginatedData.map((participant) => (
            <div key={participant.id} className="rounded-xl border bg-card p-4 space-y-2.5 shadow-sm">
              {/* Header row: name + role badge */}
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold text-sm leading-tight truncate">{participant.nombre_completo}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">{participant.codigo_u} · {participant.dni}</p>
                </div>
                <Badge variant="outline" className={`${getRoleColor(participant.rol)} text-xs shrink-0`}>
                  {participant.rol}
                </Badge>
              </div>

              {/* Second row: inscription + phone */}
              <div className="flex items-center gap-3">
                {getInscriptionBadge(participant)}
                <Badge variant="outline" className={participant.activo ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-xs' : 'bg-muted text-muted-foreground border-border/50 text-xs'}>
                  {participant.activo ? 'Activo' : 'Inactivo'}
                </Badge>
                {participant.telefono && (
                  <a
                    href={`tel:${participant.telefono}`}
                    className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <PhoneIcon className="h-3 w-3" />
                    {participant.telefono}
                  </a>
                )}
              </div>

              {/* Actions */}
              <div className="flex items-center gap-1 pt-1 border-t border-border/40">
                <Button variant="outline" size="sm" onClick={() => { setGuestProfile(participant); setGuestsOpen(true) }}><UsersIcon data-icon="inline-start" />Invitados</Button>
                {canEdit && <Suspense>
                  <EditParticipantDialog participant={participant} />
                </Suspense>}
                {canDelete && <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setParticipantToDelete(participant)}
                  aria-label={'Eliminar ' + participant.nombre_completo}
                >
                  <Trash2Icon className="h-3.5 w-3.5" />
                </Button>}
              </div>
            </div>
          ))
        )}
      </div>

      {/* DESKTOP Table View (hidden on mobile) */}
      <div className="hidden sm:block rounded-md border bg-card text-card-foreground shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[120px]">DNI</TableHead>
              <TableHead className="w-[150px]">Código U</TableHead>
              <TableHead>Nombre Completo</TableHead>
              <TableHead className="w-[120px] text-center">Inscripción</TableHead>
              <TableHead className="w-[100px] text-center">Estado</TableHead>
              <TableHead className="w-[120px]">Teléfono</TableHead>
              <TableHead className="text-right">Rol</TableHead>
              <TableHead className="w-[80px] text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              TABLE_SKELETON_KEYS.map((key) => (
                <TableRow key={key}>
                  <TableCell><Skeleton className="h-5 w-20" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-48" /></TableCell>
                  <TableCell className="text-center"><Skeleton className="h-5 w-16 mx-auto" /></TableCell>
                  <TableCell className="text-center"><Skeleton className="h-5 w-16 mx-auto" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                  <TableCell className="text-right flex justify-end">
                    <Skeleton className="h-5 w-16" />
                  </TableCell>
                  <TableCell className="text-right flex justify-end">
                    <Skeleton className="h-8 w-8 rounded-md" />
                  </TableCell>
                </TableRow>
              ))
            ) : filteredData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-24 text-center">
                  No hay participantes registrados en esta categoría.
                </TableCell>
              </TableRow>
            ) : (
              paginatedData.map((participant) => (
                <TableRow key={participant.id}>
                  <TableCell className="font-medium text-muted-foreground">{participant.dni}</TableCell>
                  <TableCell>{participant.codigo_u}</TableCell>
                  <TableCell className="font-medium">{participant.nombre_completo}</TableCell>
                  <TableCell className="text-center">
                    {getInscriptionBadge(participant)}
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge variant="outline" className={participant.activo ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30' : 'bg-muted text-muted-foreground border-border/50'}>
                      {participant.activo ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{participant.telefono || '-'}</TableCell>
                  <TableCell className="text-right">
                    <Badge 
                      variant="outline"
                      className={getRoleColor(participant.rol)}
                    >
                      {participant.rol}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right flex items-center justify-end gap-1">
                    <Button variant="outline" size="sm" onClick={() => { setGuestProfile(participant); setGuestsOpen(true) }} aria-label={'Familia e invitados de ' + participant.nombre_completo}><UsersIcon data-icon="inline-start" />Invitados</Button>
                    {canEdit && <Suspense>
                      <EditParticipantDialog participant={participant} />
                    </Suspense>}
                    {canDelete && <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-8 w-8 hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => setParticipantToDelete(participant)}
                      aria-label={'Eliminar ' + participant.nombre_completo}
                    >
                      <Trash2Icon className="h-3.5 w-3.5" />
                    </Button>}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* FOOTER PAGINATION */}
      {filteredData.length > 0 && (
        <div className="flex items-center justify-between px-4 py-3 border rounded-lg bg-card shadow-sm mt-4">
          <div className="text-xs text-muted-foreground hidden sm:block">
            Mostrando <span className="font-medium text-foreground">{(safePage - 1) * ROWS_PER_PAGE + 1}</span> a <span className="font-medium text-foreground">{Math.min(safePage * ROWS_PER_PAGE, filteredData.length)}</span> de <span className="font-medium text-foreground">{filteredData.length}</span> participantes
          </div>
          
          <div className="flex items-center gap-2 justify-between w-full sm:w-auto">
            <span className="text-xs text-muted-foreground mr-2 font-medium">
              Página {safePage} de {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={safePage <= 1}
              >
                <ChevronLeftIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Anterior</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1"
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
              >
                <span className="hidden sm:inline">Siguiente</span>
                <ChevronRightIcon className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Resumen de Inscripciones */}
      {!isLoading && data && (
        <div className="flex flex-wrap items-center gap-4 sm:gap-6 rounded-lg border bg-card p-4 shadow-sm">
          <div className="flex flex-col">
            <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Inscritos</span>
            <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {data.active.filter(hasInscription).length}
              <span className="text-sm font-normal text-muted-foreground ml-1">/ {data.active.length} activos</span>
            </span>
          </div>
          <div className="h-8 w-px bg-border hidden sm:block"></div>
          <div className="flex flex-col">
            <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Recaudado por Inscripciones</span>
            <span className="text-xl font-bold">
              S/ {(data.all.filter(hasInscription).length * 100).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      )}

      <Suspense>{guestProfile && <FamilyGuestsDrawer key={guestProfile.id} profile={guestProfile} open={guestsOpen} onOpenChange={setGuestsOpen} />}</Suspense>
      <AlertDialog open={participantToDelete !== null} onOpenChange={(open) => !open && setParticipantToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Estás completamente seguro?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción eliminará permanentemente a <strong>{participantToDelete?.nombre_completo}</strong> del sistema. No podrás deshacer esta operación.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={(e) => {
                e.preventDefault()
                handleDelete()
              }}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? 'Eliminando...' : 'Sí, eliminar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
