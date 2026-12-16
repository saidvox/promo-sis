import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/error-utils'
import { refreshMesas } from './use-mesas'

export type MesaAction = (operation: () => PromiseLike<{ error: { message: string } | null }>, message: string) => Promise<boolean>

export function useMesaAction() {
  const submitting = useRef(false)
  const [busy, setBusy] = useState(false)

  const onAction: MesaAction = async (operation, message) => {
    if (submitting.current) return false
    submitting.current = true
    setBusy(true)
    try {
      const { error } = await operation()
      if (error) throw error
      await refreshMesas()
      toast.success(message)
      return true
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo guardar. Intenta actualizar los datos.'))
      await refreshMesas()
      return false
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return { busy, onAction }
}
