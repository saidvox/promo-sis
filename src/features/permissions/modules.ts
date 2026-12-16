import type { ModuleKey, PermissionAction, PermisoModulo } from '@/types/permissions.types'

export type ModuleDefinition = {
  key: ModuleKey
  label: string
  description: string
  /** Acciones que tienen sentido en este modulo, ademas de "ver". */
  actions: Exclude<PermissionAction, 'ver'>[]
}

export const MODULES: ModuleDefinition[] = [
  { key: 'dashboard', label: 'Dashboard', description: 'Resumen general y metas', actions: [] },
  { key: 'students', label: 'Participantes', description: 'Padrón de participantes y sus datos', actions: ['crear', 'editar', 'eliminar'] },
  { key: 'payments', label: 'Pagos', description: 'Inscripciones, abonos y saldos de participantes', actions: ['crear', 'editar', 'eliminar'] },
  { key: 'mesas', label: 'Mesas', description: 'Gestionar el plano, los cupos, los invitados y sus abonos de extras', actions: ['editar'] },
  { key: 'expenses', label: 'Egresos', description: 'Gastos y sus pagos', actions: ['crear', 'editar', 'eliminar'] },
  { key: 'activities', label: 'Actividades', description: 'Actividades de recaudación y su reparto', actions: ['crear', 'editar', 'eliminar'] },
  { key: 'settings', label: 'Cuota final', description: 'Configuración de cuotas', actions: ['crear', 'editar', 'eliminar'] },
  { key: 'audit', label: 'Auditoría', description: 'Historial de acciones', actions: [] },
]

export const ACTION_LABELS: Record<PermissionAction, string> = {
  ver: 'Ver',
  crear: 'Crear',
  editar: 'Editar',
  eliminar: 'Eliminar',
}

/** En Mesas existe una sola accion de escritura: gestionar todo el modulo. */
export function actionLabel(module: ModuleKey, action: PermissionAction) {
  return module === 'mesas' && action === 'editar' ? 'Gestionar' : ACTION_LABELS[action]
}

export const ACTION_COLUMNS: Record<PermissionAction, keyof Pick<PermisoModulo, 'puede_ver' | 'puede_crear' | 'puede_editar' | 'puede_eliminar'>> = {
  ver: 'puede_ver',
  crear: 'puede_crear',
  editar: 'puede_editar',
  eliminar: 'puede_eliminar',
}

/** Igual que la base de datos: sin fila, solo lectura. */
export function permissionAllows(row: PermisoModulo | undefined, action: PermissionAction) {
  if (!row) return action === 'ver'
  return row[ACTION_COLUMNS[action]]
}
