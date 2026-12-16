import { useState, useCallback, useMemo, lazy, Suspense } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { WalletIcon, BuildingIcon, PackageIcon, ClockIcon, Trash2Icon, PencilIcon, BanknoteIcon, HistoryIcon, EyeIcon } from 'lucide-react'
import { useSWRConfig } from 'swr'
import { useModulePermissions } from '@/hooks/use-permissions'
import { supabase } from '@/lib/supabase/client'
import { getErrorMessage } from '@/lib/error-utils'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useExpenses, type EgresoRow, type EgresoWithAbonos } from '../api/use-expenses'
import { recordAuditEvent } from '@/features/audit/api/audit-events'
import { toAuditJson } from '@/features/audit/utils/audit-format'
const CreateExpenseDialog = lazy(() => import('./create-expense-dialog').then(m => ({ default: m.CreateExpenseDialog })))
const PayExpenseDialog = lazy(() => import('./pay-expense-dialog').then(m => ({ default: m.PayExpenseDialog })))
const EditExpenseDialog = lazy(() => import('./edit-expense-dialog').then(m => ({ default: m.EditExpenseDialog })))
const ManageExpensePaymentsDialog = lazy(() => import('./manage-expense-payments-dialog').then(m => ({ default: m.ManageExpensePaymentsDialog })))
const ExpenseDetailsDialog = lazy(() => import('./expense-details-dialog').then(m => ({ default: m.ExpenseDetailsDialog })))

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Progress } from '@/components/ui/progress'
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

type CategoriaTab = 'all' | 'Productora' | 'Otros'
const REFUND_CATEGORY = 'Devolución'

const MOBILE_SKELETON_KEYS = ['mobile-expense-1', 'mobile-expense-2', 'mobile-expense-3']
const TABLE_SKELETON_KEYS = ['table-expense-1', 'table-expense-2', 'table-expense-3', 'table-expense-4']

function getBalanceColorClass(value: number) {
  return value >= 0 ? "text-emerald-500" : "text-rose-500"
}

function getBalanceSymbolColorClass(value: number) {
  return value >= 0 ? "text-emerald-500/70" : "text-rose-500/70"
}

function getCategoryClass(category: EgresoRow['categoria']) {
  return category === 'Productora'
    ? "bg-blue-500/10 text-blue-600 border-blue-500/30 dark:text-blue-400"
    : "bg-muted text-muted-foreground border-border/50"
}

function getPaymentStatus(totalPaid: number, isFullyPaid: boolean) {
  if (isFullyPaid) return 'Pagado'
  return totalPaid > 0 ? 'Parcial' : 'Pendiente'
}

function getPaymentStatusClass(totalPaid: number, isFullyPaid: boolean) {
  if (isFullyPaid) {
    return "bg-emerald-500/10 text-emerald-600 border-emerald-500/30 dark:text-emerald-400"
  }
  return totalPaid > 0
    ? "bg-blue-500/10 text-blue-600 border-blue-500/30 dark:text-blue-400"
    : "bg-amber-500/10 text-amber-600 border-amber-500/30 dark:text-amber-400"
}

export function ExpensesTable() {
  const { canCreate, canEdit, canDelete } = useModulePermissions('expenses')
  const { data, isLoading, error } = useExpenses()
  const { mutate } = useSWRConfig()

  const [activeTab, setActiveTab] = useState<CategoriaTab>('all')
  const [payingEgreso, setPayingEgreso] = useState<EgresoWithAbonos | null>(null)
  const [editingEgreso, setEditingEgreso] = useState<EgresoRow | null>(null)
  const [managingPaymentsEgreso, setManagingPaymentsEgreso] = useState<EgresoWithAbonos | null>(null)
  const [viewingEgreso, setViewingEgreso] = useState<EgresoWithAbonos | null>(null)
  const [egresoToDelete, setEgresoToDelete] = useState<EgresoRow | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const handleDelete = useCallback(async () => {
    if (!egresoToDelete) return
    
    setIsDeleting(true)
    try {
      const { error } = await supabase.from('egresos').delete().eq('id', egresoToDelete.id)
      if (error) throw error
      await recordAuditEvent({
        action: 'expense.deleted',
        entityType: 'egreso',
        entityId: egresoToDelete.id,
        summary: `Elimino egreso ${egresoToDelete.concepto}`,
        metadata: {
          concepto: egresoToDelete.concepto,
          monto: egresoToDelete.monto,
          categoria: egresoToDelete.categoria,
        },
        beforeData: toAuditJson(egresoToDelete),
      })
      
      toast.success('Egreso eliminado')
      mutate('api/expenses')
      mutate('api/dashboard-stats')
      setEgresoToDelete(null)
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, 'Error al eliminar'))
    } finally {
      setIsDeleting(false)
    }
  }, [egresoToDelete, mutate])

  const filteredEgresos = useMemo(() => {
    if (!data) return []
    if (activeTab === 'all') return data.egresos
    return data.egresos.filter(e => e.categoria === activeTab || (activeTab === 'Otros' && e.categoria === REFUND_CATEGORY))
  }, [data, activeTab])

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center text-destructive">
        <p className="font-semibold text-lg">Error al cargar egresos</p>
        <p className="text-sm opacity-80">{error.message}</p>
      </div>
    )
  }

  const stats = data?.stats
  const saldoDisponible = stats?.saldoDisponible ?? 0

  return (
    <div className="space-y-6">
      {/* CARDS FINANCIERAS: 2 cols mobile, 4 cols large */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Saldo Disponible</CardTitle>
            <WalletIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-7 w-28" />
            ) : (
              <div className={cn("text-2xl font-bold tabular-nums", getBalanceColorClass(saldoDisponible))}>
                <span className={cn("text-xs sm:text-lg font-medium mr-1", getBalanceSymbolColorClass(saldoDisponible))}>S/</span>
                {(stats?.saldoDisponible ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-1">Ingresos - Egresos pagados</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pagado a Productora</CardTitle>
            <BuildingIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-7 w-28" />
            ) : (
              <div className="text-2xl font-bold tabular-nums text-blue-500">
                <span className="text-xs sm:text-lg font-medium mr-1 text-blue-500/70">S/</span>
                {(stats?.totalPagadoProductora ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-1">RG Productions</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Otros Gastos</CardTitle>
            <PackageIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-7 w-28" />
            ) : (
              <div className="text-2xl font-bold tabular-nums">
                <span className="text-xs sm:text-lg font-medium mr-1 text-muted-foreground/70">S/</span>
                {(stats?.totalPagadoOtros ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-1">Materiales, imprenta, etc.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Comprometido</CardTitle>
            <ClockIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-7 w-28" />
            ) : (
              <div className="text-2xl font-bold tabular-nums text-amber-500">
                <span className="text-xs sm:text-lg font-medium mr-1 text-amber-500/70">S/</span>
                {(stats?.totalComprometido ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-1">Pendientes de ejecutar</p>
          </CardContent>
        </Card>
      </div>

      {/* TOOLBAR: stacked on mobile, row on desktop */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as CategoriaTab)} className="w-full sm:w-auto">
          <TabsList className="grid w-full grid-cols-3 sm:w-auto sm:grid-cols-none sm:flex">
            <TabsTrigger value="all">Todos</TabsTrigger>
            <TabsTrigger value="Productora" className="data-[state=active]:text-blue-600 dark:data-[state=active]:text-blue-400">
              <span className="hidden sm:inline">Productora (RG)</span>
              <span className="sm:hidden">RG</span>
            </TabsTrigger>
            <TabsTrigger value="Otros">
              <span className="hidden sm:inline">Otros Gastos</span>
              <span className="sm:hidden">Otros</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {canCreate && <CreateExpenseDialog className="w-full sm:w-auto" />}
      </div>

      {/* MOBILE CARD VIEW */}
      <div className="block sm:hidden space-y-2">
        {isLoading ? (
          MOBILE_SKELETON_KEYS.map((key) => (
            <div key={key} className="rounded-xl border bg-card p-4 space-y-3">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-2 w-full" />
            </div>
          ))
        ) : filteredEgresos.length === 0 ? (
          <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
            No hay egresos registrados en esta categoría.
          </div>
        ) : (
          filteredEgresos.map((egreso) => {
            const totalAbonado = egreso.abonos_egresos.reduce((acc, a) => acc + a.monto_abono, 0)
            const porcentaje = Math.min(Math.round((totalAbonado / egreso.monto) * 100), 100)
            const isFullyPaid = egreso.estado === 'Pagado' || totalAbonado >= egreso.monto
            const hasPayments = totalAbonado > 0
            const isRefund = egreso.categoria === REFUND_CATEGORY

            return (
              <div key={egreso.id} className="rounded-xl border bg-card p-4 space-y-3 shadow-sm">
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5 overflow-hidden">
                    <p className="line-clamp-2 break-words font-semibold text-sm leading-tight [overflow-wrap:anywhere]">
                      {egreso.concepto}
                    </p>
                    {egreso.descripcion && (
                      <p className="line-clamp-2 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        {egreso.descripcion}
                      </p>
                    )}
                    {egreso.actividades && (
                      <p className="truncate text-[10px] text-muted-foreground">
                        Actividad: {egreso.actividades.nombre}
                        {egreso.actividad_grupos ? ` · ${egreso.actividad_grupos.nombre}` : ''}
                      </p>
                    )}
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "shrink-0 text-xs",
                      getPaymentStatusClass(totalAbonado, isFullyPaid)
                    )}
                  >
                    {getPaymentStatus(totalAbonado, isFullyPaid)}
                  </Badge>
                </div>

                {/* Amount + Progress */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">
                      {isFullyPaid ? 'Liquidado' : `S/ ${totalAbonado.toFixed(0)} de S/ ${egreso.monto.toFixed(0)}`}
                    </span>
                    <span className="font-bold text-sm tabular-nums">S/ {egreso.monto.toFixed(2)}</span>
                  </div>
                  <Progress value={porcentaje} className="h-1.5" />
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/40">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5"
                    onClick={() => setViewingEgreso(egreso)}
                  >
                    <EyeIcon className="h-3.5 w-3.5" />
                    Detalles
                  </Button>
                  {hasPayments && !isRefund && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5"
                      onClick={() => setTimeout(() => setManagingPaymentsEgreso(egreso), 50)}
                    >
                      <HistoryIcon className="h-3.5 w-3.5" />
                      Historial
                    </Button>
                  )}
                  {!isFullyPaid && (
                    <>
                    {canEdit && <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 gap-1 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10 flex-1"
                      onClick={() => setTimeout(() => setPayingEgreso(egreso), 50)}
                    >
                      <BanknoteIcon className="h-3.5 w-3.5" />
                      Abonar
                    </Button>}
                    {canEdit && <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 hover:bg-muted"
                      onClick={() => setTimeout(() => setEditingEgreso(egreso), 50)}
                    >
                      <PencilIcon className="h-3.5 w-3.5" />
                    </Button>}
                    {canDelete && <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => {
                        if (egreso.estado === 'Pagado') {
                          toast.error('No puedes eliminar un egreso ya pagado.')
                          return
                        }
                        setEgresoToDelete(egreso)
                      }}
                    >
                      <Trash2Icon className="h-3.5 w-3.5" />
                    </Button>}
                    </>
                  )}
                  {isFullyPaid && !isRefund && (
                    <p className="text-xs text-muted-foreground italic">Puedes corregir pagos desde el historial.</p>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* DESKTOP TABLE VIEW */}
      <div className="hidden sm:block rounded-xl border bg-card shadow-sm">
        <Table className="table-fixed min-w-[940px]">
          <TableHeader>
            <TableRow>
              <TableHead>Concepto</TableHead>
              <TableHead className="w-[120px]">Categoría</TableHead>
              <TableHead className="w-[120px] text-right">Monto</TableHead>
              <TableHead className="w-[130px]">Fecha Prog.</TableHead>
              <TableHead className="w-[100px] text-center">Estado</TableHead>
              <TableHead className="w-[260px] text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              TABLE_SKELETON_KEYS.map((key) => (
                <TableRow key={key}>
                  <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-20" /></TableCell>
                  <TableCell className="text-right"><Skeleton className="h-5 w-16 ml-auto" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                  <TableCell className="text-center"><Skeleton className="h-5 w-16 mx-auto" /></TableCell>
                  <TableCell className="text-right"><Skeleton className="h-8 w-24 ml-auto" /></TableCell>
                </TableRow>
              ))
            ) : filteredEgresos.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                  No hay egresos registrados en esta categoría.
                </TableCell>
              </TableRow>
            ) : (
              filteredEgresos.map((egreso) => {
                const totalAbonado = egreso.abonos_egresos.reduce((acc, a) => acc + a.monto_abono, 0)
                const porcentaje = Math.min(Math.round((totalAbonado / egreso.monto) * 100), 100)
                const isFullyPaid = egreso.estado === 'Pagado' || totalAbonado >= egreso.monto
                const hasPayments = totalAbonado > 0
                const isRefund = egreso.categoria === REFUND_CATEGORY

                return (
                  <TableRow key={egreso.id}>
                    <TableCell className="max-w-0 overflow-hidden whitespace-normal">
                      <div className="flex min-w-0 flex-col overflow-hidden">
                        <span className="truncate font-medium">{egreso.concepto}</span>
                        {egreso.descripcion && (
                          <span className="truncate text-xs text-muted-foreground">
                            {egreso.descripcion}
                          </span>
                        )}
                        {egreso.actividades && (
                          <span className="truncate text-[10px] text-muted-foreground">
                            Actividad: {egreso.actividades.nombre}
                            {egreso.actividad_grupos ? ` · ${egreso.actividad_grupos.nombre}` : ''}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn(
                          getCategoryClass(egreso.categoria)
                        )}
                      >
                        {egreso.categoria === 'Productora' ? 'RG Prod.' : egreso.categoria}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-col items-end gap-1.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold tabular-nums">
                            S/ {egreso.monto.toFixed(2)}
                          </span>
                        </div>
                        
                        <div className="w-24 space-y-1">
                          <Progress value={porcentaje} className="h-1" />
                          <div className={cn(
                            "text-[10px] tabular-nums whitespace-nowrap",
                            isFullyPaid ? "text-emerald-500 font-medium" : "text-muted-foreground"
                          )}>
                            {isFullyPaid ? 'Liquidado' : `Abonado: S/ ${totalAbonado.toFixed(0)}`}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {egreso.fecha_programada
                        ? format(new Date(egreso.fecha_programada + 'T00:00:00'), 'd MMM yyyy', { locale: es })
                        : '—'}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge
                        variant="outline"
                        className={cn(
                          getPaymentStatusClass(totalAbonado, isFullyPaid)
                        )}
                      >
                        {getPaymentStatus(totalAbonado, isFullyPaid)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Ver detalles"
                          aria-label={`Ver detalles de ${egreso.concepto}`}
                          className="h-8 w-8 hover:bg-muted"
                          onClick={() => setViewingEgreso(egreso)}
                        >
                          <EyeIcon className="h-3.5 w-3.5" />
                        </Button>
                        {hasPayments && !isRefund && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 gap-1 text-muted-foreground hover:text-foreground"
                            onClick={() => setTimeout(() => setManagingPaymentsEgreso(egreso), 50)}
                          >
                            <HistoryIcon className="h-3.5 w-3.5" />
                            Historial
                          </Button>
                        )}
                        {!isFullyPaid && (
                          <>
                            {canEdit && <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 gap-1 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10"
                              onClick={() => setTimeout(() => setPayingEgreso(egreso), 50)}
                            >
                              <BanknoteIcon className="h-3.5 w-3.5" />
                              Abonar
                            </Button>}
                            {canEdit && <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 hover:bg-muted"
                              onClick={() => setTimeout(() => setEditingEgreso(egreso), 50)}
                            >
                              <PencilIcon className="h-3.5 w-3.5" />
                            </Button>}
                            {canDelete && <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => {
                                if (egreso.estado === 'Pagado') {
                                  toast.error('No puedes eliminar un egreso ya pagado.')
                                  return
                                }
                                setEgresoToDelete(egreso)
                              }}
                            >
                              <Trash2Icon className="h-3.5 w-3.5" />
                            </Button>}
                          </>
                        )}
                        {isFullyPaid && !hasPayments && (
                          <span className="text-[10px] text-muted-foreground italic px-2">
                            Gasto finalizado
                          </span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      <Suspense>
        <PayExpenseDialog
          open={payingEgreso !== null}
          onOpenChange={(isOpen) => { if (!isOpen) setPayingEgreso(null) }}
          egreso={payingEgreso}
          saldoDisponible={stats?.saldoDisponible ?? 0}
        />

        <EditExpenseDialog
          open={editingEgreso !== null}
          onOpenChange={(isOpen) => { if (!isOpen) setEditingEgreso(null) }}
          egreso={editingEgreso}
        />

        <ManageExpensePaymentsDialog
          open={managingPaymentsEgreso !== null}
          onOpenChange={(isOpen) => { if (!isOpen) setManagingPaymentsEgreso(null) }}
          egreso={managingPaymentsEgreso}
        />

        <ExpenseDetailsDialog
          open={viewingEgreso !== null}
          onOpenChange={(isOpen) => { if (!isOpen) setViewingEgreso(null) }}
          egreso={viewingEgreso}
        />
      </Suspense>

      <AlertDialog open={egresoToDelete !== null} onOpenChange={(open) => !open && setEgresoToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este egreso?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. El egreso <strong>{egresoToDelete?.concepto}</strong> será borrado permanentemente de los registros.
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
