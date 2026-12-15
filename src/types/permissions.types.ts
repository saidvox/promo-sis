export type ModuleKey =
  | 'dashboard'
  | 'students'
  | 'payments'
  | 'mesas'
  | 'expenses'
  | 'activities'
  | 'settings'
  | 'audit'

export type PermissionAction = 'ver' | 'crear' | 'editar' | 'eliminar'

export type PermisoModulo = {
  user_id: string
  modulo: ModuleKey
  puede_ver: boolean
  puede_crear: boolean
  puede_editar: boolean
  puede_eliminar: boolean
  updated_at: string
  updated_by: string | null
}

export type UsuarioSistema = {
  user_id: string
  email: string
  nombre_completo: string | null
  username: string | null
  rol: string | null
  ultimo_ingreso: string | null
  creado: string
  es_dueno: boolean
}
