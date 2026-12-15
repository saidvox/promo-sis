import { useCallback, useMemo, type ReactNode } from 'react'
import { PermissionsContext, type PermissionsContextValue } from '@/components/permissions-context'
import useSWR from 'swr'
import { supabase } from '@/lib/supabase/client'
import { useAuth } from '@/hooks/use-auth'
import { permissionAllows } from '@/features/permissions/modules'
import type { ModuleKey, PermissionAction, PermisoModulo } from '@/types/permissions.types'

type MyPermissions = { isOwner: boolean; rows: PermisoModulo[] }

async function fetchMyPermissions([, userId]: readonly [string, string]): Promise<MyPermissions> {
  const [owner, rows] = await Promise.all([
    supabase.rpc('es_dueno_sistema'),
    supabase.from('permisos_modulos').select('*').eq('user_id', userId),
  ])
  if (owner.error) throw owner.error
  if (rows.error) throw rows.error
  return { isOwner: Boolean(owner.data), rows: rows.data ?? [] }
}

export function PermissionsProvider({ children }: { readonly children: ReactNode }) {
  const { session } = useAuth()
  const userId = session?.user.id
  const { data, isLoading } = useSWR<MyPermissions, Error>(
    userId ? ['auth/permissions', userId] as const : null,
    fetchMyPermissions,
    { revalidateOnFocus: true, refreshInterval: 60_000, keepPreviousData: false },
  )

  const can = useCallback((module: ModuleKey, action: PermissionAction) => {
    if (!data) return false
    if (data.isOwner) return true
    return permissionAllows(data.rows.find((row) => row.modulo === module), action)
  }, [data])

  const value = useMemo<PermissionsContextValue>(
    () => ({ isOwner: Boolean(data?.isOwner), isLoading: isLoading && !data, can }),
    [data, isLoading, can],
  )

  return <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>
}
