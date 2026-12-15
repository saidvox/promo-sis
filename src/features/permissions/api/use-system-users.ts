import useSWR, { mutate } from 'swr'
import { supabase } from '@/lib/supabase/client'
import type { ModuleKey, PermisoModulo, UsuarioSistema } from '@/types/permissions.types'

export type SystemUsersData = {
  users: UsuarioSistema[]
  permissions: PermisoModulo[]
}

const KEY = 'api/system-users-permissions'

async function fetchSystemUsers(): Promise<SystemUsersData> {
  const [users, permissions] = await Promise.all([
    supabase.rpc('listar_usuarios_sistema'),
    supabase.from('permisos_modulos').select('*'),
  ])
  if (users.error) throw users.error
  if (permissions.error) throw permissions.error
  return { users: users.data ?? [], permissions: permissions.data ?? [] }
}

export function useSystemUsers() {
  return useSWR<SystemUsersData, Error>(KEY, fetchSystemUsers, { revalidateOnFocus: true })
}

export type PermissionDraft = Record<ModuleKey, Pick<PermisoModulo, 'puede_ver' | 'puede_crear' | 'puede_editar' | 'puede_eliminar'>>

export async function saveUserPermissions(userId: string, draft: PermissionDraft) {
  const rows = (Object.keys(draft) as ModuleKey[]).map((modulo) => ({ user_id: userId, modulo, ...draft[modulo] }))
  const { error } = await supabase.from('permisos_modulos').upsert(rows, { onConflict: 'user_id,modulo' })
  if (error) throw error
  await Promise.all([
    mutate(KEY),
    mutate((key) => Array.isArray(key) && key[0] === 'auth/permissions'),
  ])
}
