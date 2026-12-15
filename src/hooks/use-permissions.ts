import { useContext } from 'react'
import { PermissionsContext } from '@/components/permissions-context'
import type { ModuleKey } from '@/types/permissions.types'

export function usePermissions() {
  const context = useContext(PermissionsContext)
  if (context === undefined) throw new Error('usePermissions must be used within a PermissionsProvider')
  return context
}

/** Permisos de un modulo concreto, listos para mostrar u ocultar acciones. */
export function useModulePermissions(module: ModuleKey) {
  const { can } = usePermissions()
  return {
    canView: can(module, 'ver'),
    canCreate: can(module, 'crear'),
    canEdit: can(module, 'editar'),
    canDelete: can(module, 'eliminar'),
  }
}
