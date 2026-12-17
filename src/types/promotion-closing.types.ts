export type PromotionClosingPayment = {
  id: string
  perfil_id: string
  monto: number
  fecha: string
  fecha_abono?: string | null
  anulado?: boolean
  referencia: string
  voucher_path: string | null
  created_at: string
}

export type PromotionRefund = {
  id: string
  perfil_id: string
  monto: number
  fecha: string
  referencia: string
  created_at: string
}

export type PromotionClosingBalance = {
  perfil_id: string
  activo: boolean
  meta_promocion: number
  abonado_promocion: number
  costo_extras: number
  abono_directo_extras: number
  asignado_extras: number
  excedente: number
  saldo_promocion: number
  maximo_asignable: number
  aplicado_extras: number
  total_abonado: number
  saldo_extras: number
  por_devolver: number
  devuelto?: number
}
