import { supabase } from '@/lib/supabase/client'
import { discardRejectedVoucher, registerMesaPayment, uploadPaymentVoucher } from '@/features/mesas/api/mesa-vouchers'

export async function registerParticipantPayment(input: {
  id: string; profileId: string; promotion: number; extras: number; date: string; method: string; reference: string; file: File | null
}) {
  if (input.extras > 0 && !input.file) {
    return { error: { message: 'Adjunta la imagen del comprobante para registrar el pago de extras.' } }
  }
  if (!input.promotion) return registerMesaPayment({ ...input, amount: input.extras })

  const upload = await uploadPaymentVoucher(input, 'cierre')
  const args = {
    p_id: input.id, p_perfil_id: input.profileId, p_fecha: input.date, p_referencia: input.reference, p_voucher_path: upload.path,
  }
  const { error } = input.extras > 0 ? await supabase.rpc('registrar_pago_promocion_y_extras', {
    ...args, p_monto_promocion: input.promotion, p_monto_extras: input.extras, p_metodo: input.method,
  }) : await supabase.rpc('registrar_abono_cierre', { ...args, p_monto: input.promotion })
  await discardRejectedVoucher(upload, error)

  if (input.extras > 0 && error?.code === 'PGRST202') {
    return { error: { message: 'El pago conjunto requiere actualizar la base de datos. El depósito no se ha registrado.' } }
  }
  return { error }
}
