import { Progress } from '@/components/ui/progress'
import { formatMoney, PROMOTION_GOAL } from '@/features/payments/utils/participant-totals'
import { useDashboardStats } from '@/features/payments/api/use-dashboard-stats'
import { usePayments } from '@/features/payments/api/use-payments'
import { useRecentAuditLogs } from '@/features/audit/api/audit-events'
import { formatAuditDate, getMetadataValue } from '@/features/audit/utils/audit-format'
import {
  Card,
  CardContent,
  CardDescription,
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
import { Skeleton } from '@/components/ui/skeleton'
import { TrendingUp, WalletMinimal, Users2, ArrowDownCircle } from 'lucide-react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'


function getPaymentBadgeVariant(status: string) {
  if (status === 'Pagado') return 'default'
  if (status === 'Pendiente') return 'secondary'
  return 'destructive'
}

function getPaymentBadgeClass(status: string) {
  if (status === 'Pagado') {
    return "text-xs bg-primary text-primary-foreground hover:bg-primary/80"
  }
  return "text-xs"
}

export function DashboardPage() {
  const { data: stats, isLoading: isStatsLoading, error: statsError } = useDashboardStats()
  const { data: payments, isLoading: isPaymentsLoading, error: paymentsError } = usePayments()
  const { data: recentAuditLogs, isLoading: isAuditLoading } = useRecentAuditLogs(8)

  const goal = (stats?.promotionTarget ?? 0) + (stats?.extrasTarget ?? 0)
  const covered = stats?.goalCovered ?? 0
  const progressPercentage = goal > 0 ? Math.min((covered / goal) * 100, 100) : 0

  if (statsError || paymentsError) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <div className="text-center text-destructive">
          <h2 className="text-xl font-bold">Error cargando información</h2>
          <p>No se pudo conectar a la base de datos.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 space-y-4 p-4 sm:p-6">
      {/* Stats Grid: 2 cols on mobile, 4 on large */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {/* RECAUDADO (Income) */}
        <Card className="relative overflow-hidden border-t-2 border-t-emerald-500 shadow-sm transition-all hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 px-4 pt-4">
            <CardTitle className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recaudado</CardTitle>
            <div className="p-1.5 bg-emerald-500/10 rounded-lg shrink-0">
              <TrendingUp className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-emerald-600" />
            </div>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {isStatsLoading ? (
              <Skeleton className="h-7 w-24" />
            ) : (
              <div className="text-xl sm:text-3xl font-bold tabular-nums text-emerald-700">
                <span className="text-xs sm:text-lg font-medium mr-1 text-emerald-600/70">S/</span>
                {stats?.totalIncome.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
            )}
            <p className="text-[10px] sm:text-xs text-muted-foreground mt-1.5 font-medium">Ingresos históricos</p>
          </CardContent>
        </Card>

        {/* EGRESOS (Expenses) */}
        <Card className="relative overflow-hidden border-t-2 border-t-rose-500 shadow-sm transition-all hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 px-4 pt-4">
            <CardTitle className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground">Egresos</CardTitle>
            <div className="p-1.5 bg-rose-500/10 rounded-lg shrink-0">
              <ArrowDownCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-rose-600" />
            </div>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {isStatsLoading ? (
              <Skeleton className="h-7 w-24" />
            ) : (
              <div className="text-xl sm:text-3xl font-bold tabular-nums text-rose-700">
                <span className="text-xs sm:text-lg font-medium mr-1 text-rose-600/70">S/</span>
                {stats?.totalExpenses.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
            )}
            <p className="text-[10px] sm:text-xs text-muted-foreground mt-1.5 font-medium">Gastos totales</p>
          </CardContent>
        </Card>

        {/* SALDO CAJA (Balance) */}
        <Card className="relative overflow-hidden border-t-2 border-t-indigo-500 shadow-sm transition-all hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 px-4 pt-4">
            <CardTitle className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground">Saldo Caja</CardTitle>
            <div className="p-1.5 bg-indigo-500/10 rounded-lg shrink-0">
              <WalletMinimal className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-indigo-600" />
            </div>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {isStatsLoading ? (
              <Skeleton className="h-7 w-24" />
            ) : (
              <div className="text-xl sm:text-3xl font-bold tabular-nums text-indigo-700">
                <span className="text-xs sm:text-lg font-medium mr-1 text-indigo-600/70">S/</span>
                {stats?.balance.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
              </div>
            )}
            <p className="text-[10px] sm:text-xs text-muted-foreground mt-1.5 font-medium">Liquidez actual</p>
          </CardContent>
        </Card>

        {/* ESTUDIANTES CON DEUDA (Debt) */}
        <Card className="relative overflow-hidden border-t-2 border-t-amber-500 shadow-sm transition-all hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 px-4 pt-4">
            <CardTitle className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground">Con Deuda</CardTitle>
            <div className="p-1.5 bg-amber-500/10 rounded-lg shrink-0">
              <Users2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-600" />
            </div>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {isStatsLoading ? (
              <Skeleton className="h-7 w-12" />
            ) : (
              <div className="flex items-baseline gap-1.5">
                <div className="text-xl sm:text-3xl font-bold text-amber-700">
                  {stats?.pendingStudentsCount}
                </div>
                <span className="text-xs sm:text-sm font-medium text-amber-600/70">alumnos</span>
              </div>
            )}
            <p className="text-[10px] sm:text-xs text-muted-foreground mt-1.5 font-medium">Con pagos pendientes</p>
          </CardContent>
        </Card>
      </div>

      {/* Bottom section: stacked on mobile, side-by-side on large */}
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-7">
        <Card className="lg:col-span-4">
          <CardHeader className="px-4 sm:px-6">
            <CardTitle>Pagos Recientes</CardTitle>
            <CardDescription>
              Transacciones confirmadas durante esta semana.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-2 sm:px-6">
            {isPaymentsLoading ? (
              <div className="space-y-4 px-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Alumno</TableHead>
                    <TableHead className="hidden md:table-cell">Cuota</TableHead>
                    <TableHead className="hidden md:table-cell">Fecha y hora</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Monto</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments?.slice(0, 5).map((pago) => {
                    const paymentStatus = pago.estado ?? 'Pendiente'
                    const paymentVariant = getPaymentBadgeVariant(paymentStatus)
                    const paymentClassName = getPaymentBadgeClass(paymentStatus)
                    const paymentActor = recentAuditLogs?.find((log) =>
                      (log.entity_type === 'pago' && log.entity_id === pago.id) ||
                      String(getMetadataValue(log.metadata, 'pago_id') ?? '') === pago.id
                    )

                    return (
                    <TableRow key={pago.id}>
                      <TableCell>
                        <div className="font-medium text-sm leading-tight">{pago.perfil?.nombre_completo}</div>
                        <div className="text-xs text-muted-foreground">{pago.perfil?.codigo_u}</div>
                        {paymentActor && (
                          <div className="mt-1 text-[11px] text-muted-foreground">
                            Registrado por @{paymentActor.actor_username}
                          </div>
                        )}
                        {pago.created_at && (
                          <div className="mt-1 text-[11px] text-muted-foreground md:hidden">
                            {format(new Date(pago.created_at), 'd MMM yyyy, HH:mm', { locale: es })}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{pago.config_cuotas?.mes_nombre}</TableCell>
                      <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                        {pago.created_at
                          ? format(new Date(pago.created_at), 'd MMM yyyy, HH:mm', { locale: es })
                          : '-'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={paymentVariant}
                          className={paymentClassName}
                        >
                          {paymentStatus}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums text-sm">
                        S/ {pago.monto_pagado.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </TableCell>
                    </TableRow>
                    )
                  })}
                  {(!payments || payments.length === 0) && (
                    <TableRow>
                      <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                        No se ha registrado ninguna operación financiera aún.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Meta de recaudación</CardTitle>
            <CardDescription>Cuota de promoción e invitados adicionales registrados.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {isStatsLoading || !stats ? <Skeleton className="h-40 w-full" /> : <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-2xl font-bold tabular-nums sm:text-4xl">{formatMoney(goal)}</strong>
                <Badge variant="secondary" className="tabular-nums">{progressPercentage.toFixed(1)}% cubierto</Badge>
              </div>
              <dl className="flex flex-col gap-2 text-xs tabular-nums sm:text-sm">
                <div className="flex flex-wrap justify-between gap-x-2"><dt className="text-muted-foreground">Promoción · {stats.activeParticipants} × {formatMoney(PROMOTION_GOAL)}</dt><dd>{formatMoney(stats.promotionTarget)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Extras registrados</dt><dd>{formatMoney(stats.extrasTarget)}</dd></div>
              </dl>
              <Progress value={progressPercentage} aria-label="Avance de la meta de recaudación" />
              <div className="flex flex-wrap justify-between gap-2 text-xs tabular-nums sm:text-sm">
                <span>Cubierto <strong>{formatMoney(covered)}</strong></span>
                <span>Falta <strong>{formatMoney(stats.goalPending)}</strong></span>
              </div>
            </>}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="px-4 sm:px-6">
          <CardTitle>Actividad reciente</CardTitle>
          <CardDescription>Ultimas acciones criticas registradas por auditoria.</CardDescription>
        </CardHeader>
        <CardContent className="px-4 sm:px-6">
          {isAuditLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : recentAuditLogs?.length ? (
            <div className="divide-y divide-border/60">
              {recentAuditLogs.slice(0, 5).map((log) => (
                <div key={log.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{log.summary}</p>
                    <p className="text-xs text-muted-foreground">@{log.actor_username} · {log.entity_type}</p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatAuditDate(log.created_at)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              Aun no hay actividad auditada.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
