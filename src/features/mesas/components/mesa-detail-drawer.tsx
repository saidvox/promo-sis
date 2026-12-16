import { ArmchairIcon, UsersIcon, XIcon } from 'lucide-react'
import { useIsMobile } from '@/hooks/use-mobile'
import { getPageHref } from '@/hooks/use-navigation'
import { useModulePermissions } from '@/hooks/use-permissions'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import type { MatrixData } from '@/features/payments/api/use-payments-matrix'
import type { SalonObjeto } from '@/types/mesas.types'
import type { MesasData } from '../api/use-mesas'
import type { MesaAction } from '../api/use-mesa-action'
import { MesaObjectPanel } from './mesa-object-panel'
import { MesaAssignmentControl } from './mesa-assignment-control'
import { familyColor } from '../utils/salon-geometry'

export function MesaDetailDrawer({ object, open, onOpenChange, matrix, data, busy, onAction }: {
  object?: SalonObjeto; open: boolean; onOpenChange: (open: boolean) => void
  matrix: MatrixData; data: MesasData; busy: boolean; onAction: MesaAction
}) {
  const mobile = useIsMobile()
  const { canView: canViewPayments } = useModulePermissions('payments')
  const profile = matrix.perfilesInscritos.find((item) => item.id === object?.perfil_id)
  const rank = profile ? matrix.paymentOrder[profile.id]?.rank : null
  return (
    <Drawer open={open && Boolean(object)} onOpenChange={onOpenChange} showSwipeHandle={mobile} swipeDirection={mobile ? 'down' : 'right'}>
      <DrawerContent className="data-[swipe-axis=x]:sm:[--drawer-content-width:31rem] data-[swipe-axis=y]:[--drawer-content-max-height:92dvh] motion-reduce:transition-none">
        <DrawerHeader className="relative gap-3 border-b p-5 text-left">
          <DrawerClose render={<Button variant="ghost" size="icon-sm" className="absolute top-4 right-4" aria-label="Cerrar detalle de mesa" />}><XIcon /></DrawerClose>
          <div className="flex items-center gap-3 pr-7">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border bg-muted/40" style={profile ? { color: familyColor(profile.rol) } : undefined}>
              {profile ? <UsersIcon className="size-5" /> : <ArmchairIcon className="size-5" />}
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <DrawerTitle>{profile?.nombre_completo ?? object?.nombre ?? 'Detalle de mesa'}</DrawerTitle>
              <DrawerDescription>{profile ? profile.codigo_u + ' · ' + object?.nombre : object?.tipo === 'mesa_extras' ? 'Mesa compartida de ocho asientos' : 'Distribución del salón'}</DrawerDescription>
              {rank != null && <Badge variant="secondary">Puesto {rank}</Badge>}
            </div>
          </div>
        </DrawerHeader>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5">
          {object && profile ? (
            <div className="flex flex-col gap-4">
              <h2 className="text-sm font-semibold">Asignación de mesa</h2>
              <MesaAssignmentControl key={object.id + '-' + object.version} object={object} objects={data.objetos} profiles={matrix.perfilesInscritos} paymentOrder={matrix.paymentOrder} busy={busy} onAction={onAction} />
              {canViewPayments && <a className={buttonVariants({ variant: 'outline' })} href={getPageHref('payments', profile.id)}>
                Ver pagos y extras de esta familia
              </a>}
            </div>
          ) : object && <MesaObjectPanel key={object.id + '-' + object.version} object={object} data={data} matrix={matrix} busy={busy} onAction={onAction} />}
        </div>
        <DrawerFooter className="border-t p-4">
          <DrawerClose render={<Button variant="outline" />}>Cerrar detalle</DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
