import { createContext } from 'react'
import type { ModuleKey, PermissionAction } from '@/types/permissions.types'

export type PermissionsContextValue = {
  isOwner: boolean
  isLoading: boolean
  can: (module: ModuleKey, action: PermissionAction) => boolean
}

export const PermissionsContext = createContext<PermissionsContextValue | undefined>(undefined)
