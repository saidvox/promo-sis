import { lazy, Suspense, useEffect } from 'react'
import { SWRConfig } from 'swr'
import { AuthProvider } from '@/components/auth-provider'
import { PermissionsProvider } from '@/components/permissions-provider'
import { usePermissions } from '@/hooks/use-permissions'
import type { ModuleKey } from '@/types/permissions.types'
import { ShieldAlertIcon } from 'lucide-react'
import { AppSidebar } from '@/components/app-sidebar'
import { SiteHeader } from '@/components/site-header'
import { ThemeProvider } from '@/components/theme-provider'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useAuth } from '@/hooks/use-auth'
import { NavigationProvider, useNavigation } from '@/hooks/use-navigation'
import { DashboardPage } from '@/pages/dashboard-page'
import { ExpensesPage } from '@/pages/expenses-page'
import { LoginPage } from '@/pages/login-page'
import { PaymentsPage } from '@/pages/payments-page'
import { SettingsPage } from '@/pages/settings-page'
import { StudentsPage } from '@/pages/students-page'
import { ActivitiesPage } from '@/pages/activities-page'
import { AuditPage } from '@/pages/audit-page'
import { UsernameSetupPage } from '@/pages/username-setup-page'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
const PermissionsPage = lazy(() => import('@/pages/permissions-page').then((module) => ({ default: module.PermissionsPage })))
const MesasPage = lazy(() => import('@/pages/mesas-page').then((module) => ({ default: module.MesasPage })))

const PAGE_TITLES = {
  dashboard: 'Dashboard Principal',
  students: 'Gestion de Participantes',
  payments: 'Registro de Pagos',
  expenses: 'Control de Egresos',
  activities: 'Actividades de Recaudacion',
  settings: 'Cuota final',
  audit: 'Auditoria',
  mesas: 'Mesas e invitados',
  permissions: 'Permisos de usuarios',
} as const

const swrViewConfig = {
  revalidateOnFocus: false,
  revalidateIfStale: false,
  keepPreviousData: true,
  dedupingInterval: 30_000,
  focusThrottleInterval: 30_000,
}

function NoAccess() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center" role="alert">
      <ShieldAlertIcon className="size-8 text-muted-foreground" />
      <p className="font-medium">No tienes acceso a este módulo</p>
      <p className="text-sm text-muted-foreground">Pide acceso al administrador del sistema.</p>
    </div>
  )
}

function MainContent() {
  const { currentPage } = useNavigation()
  const { can, isOwner, isLoading } = usePermissions()
  const allowed = currentPage === 'permissions' ? isOwner : can(currentPage as ModuleKey, 'ver')

  useEffect(() => {
    document.title = `${PAGE_TITLES[currentPage]} | Promocion Sistemas`
  }, [currentPage])

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <SiteHeader title={PAGE_TITLES[currentPage]} />
        {isLoading ? <Skeleton className="m-6 h-[70vh]" /> : !allowed ? <NoAccess /> : <>
        {currentPage === 'dashboard' && <DashboardPage />}
        {currentPage === 'students' && <StudentsPage />}
        {currentPage === 'payments' && <PaymentsPage />}
        {currentPage === 'mesas' && (
          <Suspense fallback={<Skeleton className="m-6 h-[70vh]" />}>
            <MesasPage />
          </Suspense>
        )}
        {currentPage === 'expenses' && <ExpensesPage />}
        {currentPage === 'activities' && <ActivitiesPage />}
        {currentPage === 'settings' && <SettingsPage />}
        {currentPage === 'audit' && <AuditPage />}
        {currentPage === 'permissions' && (
          <Suspense fallback={<Skeleton className="m-6 h-[70vh]" />}>
            <PermissionsPage />
          </Suspense>
        )}
        </>}
      </SidebarInset>
    </SidebarProvider>
  )
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}

function AppContent() {
  const { session, profile, isInitializing, isProfileLoading, profileError, refreshProfile } = useAuth()

  if (isInitializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="animate-pulse space-y-4 text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-muted" />
          <p className="font-medium tracking-tight text-muted-foreground">
            Cargando entorno...
          </p>
        </div>
      </div>
    )
  }

  return (
    <ThemeProvider defaultTheme="dark" storageKey="promo-ui-theme">
      <SWRConfig value={swrViewConfig}>
        <TooltipProvider>
          <Toaster position="top-center" />
          {!session ? (
            <LoginPage />
          ) : isProfileLoading ? (
            <div className="flex min-h-screen items-center justify-center bg-background">
              <div className="animate-pulse space-y-4 text-center">
                <div className="mx-auto h-12 w-12 rounded-full bg-muted" />
                <p className="font-medium tracking-tight text-muted-foreground">
                  Preparando perfil...
                </p>
              </div>
            </div>
          ) : profileError && !profile ? (
            <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6" role="alert">
              <p className="font-medium">No se pudo cargar tu perfil</p>
              <p className="text-sm text-muted-foreground">{profileError.message}</p>
              <Button onClick={() => { void refreshProfile() }}>Volver a intentar</Button>
            </div>
          ) : !profile?.username ? (
            <UsernameSetupPage />
          ) : (
            <PermissionsProvider>
              <NavigationProvider>
                <MainContent />
              </NavigationProvider>
            </PermissionsProvider>
          )}
        </TooltipProvider>
      </SWRConfig>
    </ThemeProvider>
  )
}

export default App
