import { usePermissions } from '@/hooks/use-permissions'

/**
 * Mesas tiene una sola accion de escritura: gestionar (asignar, quitar, extras,
 * cesiones, invitados y pagos de extras). La base de datos aplica la misma regla.
 */
export function useMesaPermissions() {
  const { can } = usePermissions()
  const manage = can('mesas', 'editar')
  return {
    readOnly: !manage,
    canManage: () => manage,
  }
}
