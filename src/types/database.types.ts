import type { PromotionClosingBalance, PromotionClosingPayment, PromotionRefund } from './promotion-closing.types'
import type { PermisoModulo, UsuarioSistema } from './permissions.types'
import type { Mesa, MesaResumen, MesaAsiento, MesaCesion, MesaAbono, MesaInvitado, MesaCuenta, SalonObjeto, MesaTable } from './mesas.types'

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      promocion_abonos_cierre: MesaTable<PromotionClosingPayment>
      promocion_devoluciones: MesaTable<PromotionRefund>
      mesas: MesaTable<Mesa>
      mesa_cesiones: MesaTable<MesaCesion>
      mesa_abonos: MesaTable<MesaAbono>
      mesa_asientos: MesaTable<MesaAsiento>
      mesa_invitados: MesaTable<MesaInvitado>
      mesa_invitados_versiones: MesaTable<{ perfil_id: string; version: number }>
      mesa_cuentas_sistema: MesaTable<MesaCuenta>
      salon_objetos: MesaTable<SalonObjeto>
      permisos_modulos: MesaTable<PermisoModulo>
      abonos_egresos: {
        Row: {
          created_at: string
          egreso_id: string
          fecha_pago: string
          id: string
          monto_abono: number
          voucher_filename: string | null
          voucher_mime_type: string | null
          voucher_path: string | null
          voucher_size: number | null
          voucher_uploaded_at: string | null
        }
        Insert: {
          created_at?: string
          egreso_id: string
          fecha_pago?: string
          id?: string
          monto_abono?: number
          voucher_filename?: string | null
          voucher_mime_type?: string | null
          voucher_path?: string | null
          voucher_size?: number | null
          voucher_uploaded_at?: string | null
        }
        Update: {
          created_at?: string
          egreso_id?: string
          fecha_pago?: string
          id?: string
          monto_abono?: number
          voucher_filename?: string | null
          voucher_mime_type?: string | null
          voucher_path?: string | null
          voucher_size?: number | null
          voucher_uploaded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "abonos_egresos_egreso_id_fkey"
            columns: ["egreso_id"]
            isOneToOne: false
            referencedRelation: "egresos"
            referencedColumns: ["id"]
          },
        ]
      }
      actividad_grupos: {
        Row: {
          actividad_id: string
          costo_premio: number
          created_at: string
          id: string
          nombre: string
          notas: string | null
          premio: string | null
          updated_at: string
        }
        Insert: {
          actividad_id: string
          costo_premio?: number
          created_at?: string
          id?: string
          nombre: string
          notas?: string | null
          premio?: string | null
          updated_at?: string
        }
        Update: {
          actividad_id?: string
          costo_premio?: number
          created_at?: string
          id?: string
          nombre?: string
          notes?: string | null // Wait, in the database it is notas
          notas?: string | null
          premio?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "actividad_grupos_actividad_id_fkey"
            columns: ["actividad_id"]
            isOneToOne: false
            referencedRelation: "actividades"
            referencedColumns: ["id"]
          },
        ]
      }
      actividad_participantes: {
        Row: {
          actividad_id: string
          aporte_premio: number
          created_at: string
          cuota_id: string | null
          grupo_id: string | null
          id: string
          monto_beneficio: number
          monto_beneficio_aplicado: number
          monto_beneficio_pendiente: number
          monto_bruto: number
          monto_promocion: number
          notas: string | null
          perfil_id: string
          unidades_vendidas: number
          updated_at: string
        }
        Insert: {
          actividad_id: string
          aporte_premio?: number
          created_at?: string
          cuota_id?: string | null
          grupo_id?: string | null
          id?: string
          monto_beneficio?: number
          monto_beneficio_aplicado?: number
          monto_beneficio_pendiente?: number
          monto_bruto?: number
          monto_promocion?: number
          notas?: string | null
          perfil_id: string
          unidades_vendidas?: number
          updated_at?: string
        }
        Update: {
          actividad_id?: string
          aporte_premio?: number
          created_at?: string
          cuota_id?: string | null
          grupo_id?: string | null
          id?: string
          monto_beneficio?: number
          monto_beneficio_aplicado?: number
          monto_beneficio_pendiente?: number
          monto_bruto?: number
          monto_promocion?: number
          notas?: string | null
          perfil_id?: string
          unidades_vendidas?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "actividad_participantes_actividad_id_fkey"
            columns: ["actividad_id"]
            isOneToOne: false
            referencedRelation: "actividades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actividad_participantes_cuota_id_fkey"
            columns: ["cuota_id"]
            isOneToOne: false
            referencedRelation: "config_cuotas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actividad_participantes_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "actividad_grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actividad_participantes_perfil_id_fkey"
            columns: ["perfil_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      actividades: {
        Row: {
          created_at: string | null
          descripcion: string | null
          estado: string
          etiqueta_unidad: string
          fecha_evento: string
          id: string
          minimo_unidades_beneficio: number
          monto_beneficio_unitario: number
          monto_promocion_unitario: number
          monto_recaudado: number
          nombre: string
          precio_unitario: number
          tipo_actividad: string
          total_beneficio: number
          total_bruto: number
          total_premios_externos: number
          total_promocion: number
          updated_at: string | null
          usa_grupos: boolean
          usa_premios: boolean
        }
        Insert: {
          created_at?: string | null
          descripcion?: string | null
          estado?: string
          etiqueta_unidad?: string
          fecha_evento: string
          id?: string
          minimo_unidades_beneficio?: number
          monto_beneficio_unitario?: number
          monto_promocion_unitario?: number
          monto_recaudado?: number
          nombre: string
          precio_unitario?: number
          tipo_actividad?: string
          total_beneficio?: number
          total_bruto?: number
          total_premios_externos?: number
          total_promocion?: number
          usa_grupos?: boolean
          usa_premios?: boolean
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          descripcion?: string | null
          estado?: string
          etiqueta_unidad?: string
          fecha_evento?: string
          id?: string
          minimo_unidades_beneficio?: number
          monto_beneficio_unitario?: number
          monto_promocion_unitario?: number
          monto_recaudado?: number
          nombre?: string
          precio_unitario?: number
          tipo_actividad?: string
          total_beneficio?: number
          total_bruto?: number
          total_premios_externos?: number
          total_promocion?: number
          usa_grupos?: boolean
          usa_premios?: boolean
          updated_at?: string | null
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          actor_display_name: string
          actor_id: string
          actor_username: string
          after_data: Json | null
          before_data: Json | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: Json
          summary: string
        }
        Insert: {
          action: string
          actor_display_name?: string
          actor_id?: string
          actor_username?: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: Json
          summary: string
        }
        Update: {
          action?: string
          actor_display_name?: string
          actor_id?: string
          actor_username?: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: Json
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      config_cuotas: {
        Row: {
          activo: boolean | null
          created_at: string | null
          fecha_vencimiento: string | null
          id: string
          mes_nombre: string
          monto: number
          updated_at: string | null
        }
        Insert: {
          activo?: boolean | null
          created_at?: string | null
          fecha_vencimiento?: string | null
          id?: string
          mes_nombre: string
          monto: number
          updated_at?: string | null
        }
        Update: {
          activo?: boolean | null
          created_at?: string | null
          fecha_vencimiento?: string | null
          id?: string
          mes_nombre?: string
          monto?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      egresos: {
        Row: {
          actividad_grupo_id: string | null
          actividad_id: string | null
          categoria: string
          concepto: string
          created_at: string | null
          descripcion: string | null
          estado: string
          fecha_programada: string | null
          id: string
          monto: number
          perfil_id: string | null
          updated_at: string | null
        }
        Insert: {
          actividad_grupo_id?: string | null
          actividad_id?: string | null
          categoria?: string
          concepto: string
          created_at?: string | null
          descripcion?: string | null
          estado?: string
          fecha_programada?: string | null
          id?: string
          monto: number
          perfil_id?: string | null
          updated_at?: string | null
        }
        Update: {
          actividad_grupo_id?: string | null
          actividad_id?: string | null
          categoria?: string
          concepto?: string
          created_at?: string | null
          descripcion?: string | null
          estado?: string
          fecha_programada?: string | null
          id?: string
          monto?: number
          perfil_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "egresos_actividad_grupo_id_fkey"
            columns: ["actividad_grupo_id"]
            isOneToOne: false
            referencedRelation: "actividad_grupos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "egresos_actividad_id_fkey"
            columns: ["actividad_id"]
            isOneToOne: false
            referencedRelation: "actividades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "egresos_perfil_id_fkey"
            columns: ["perfil_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      inscripciones: {
        Row: {
          created_at: string
          fecha_abono?: string | null
          id: string
          metodo_pago: string | null
          monto: number
          perfil_id: string
          url_voucher: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          metodo_pago?: string | null
          monto?: number
          perfil_id: string
          url_voucher?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          metodo_pago?: string | null
          monto?: number
          perfil_id?: string
          url_voucher?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inscripciones_perfil_id_fkey"
            columns: ["perfil_id"]
            isOneToOne: true
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pago_movimientos: {
        Row: {
          actividad_id: string | null
          actividad_participante_id: string | null
          created_at: string
          cuota_id: string
          es_ajuste_historico: boolean
          fecha_abono?: string | null
          id: string
          monto: number
          nota: string | null
          origen: string
          pago_id: string | null
          perfil_id: string
          voucher_filename: string | null
          voucher_mime_type: string | null
          voucher_path: string | null
          voucher_size: number | null
          voucher_uploaded_at: string | null
        }
        Insert: {
          actividad_id?: string | null
          actividad_participante_id?: string | null
          created_at?: string
          cuota_id: string
          es_ajuste_historico?: boolean
          id?: string
          monto: number
          nota?: string | null
          origen?: string
          pago_id?: string | null
          perfil_id: string
          voucher_filename?: string | null
          voucher_mime_type?: string | null
          voucher_path?: string | null
          voucher_size?: number | null
          voucher_uploaded_at?: string | null
        }
        Update: {
          actividad_id?: string | null
          actividad_participante_id?: string | null
          created_at?: string
          cuota_id?: string
          es_ajuste_historico?: boolean
          id?: string
          monto?: number
          nota?: string | null
          origen?: string
          pago_id?: string | null
          perfil_id?: string
          voucher_filename?: string | null
          voucher_mime_type?: string | null
          voucher_path?: string | null
          voucher_size?: number | null
          voucher_uploaded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pago_movimientos_actividad_id_fkey"
            columns: ["actividad_id"]
            isOneToOne: false
            referencedRelation: "actividades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pago_movimientos_actividad_participante_id_fkey"
            columns: ["actividad_participante_id"]
            isOneToOne: false
            referencedRelation: "actividad_participantes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pago_movimientos_cuota_id_fkey"
            columns: ["cuota_id"]
            isOneToOne: false
            referencedRelation: "config_cuotas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pago_movimientos_pago_id_fkey"
            columns: ["pago_id"]
            isOneToOne: false
            referencedRelation: "pagos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pago_movimientos_perfil_id_fkey"
            columns: ["perfil_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pagos: {
        Row: {
          created_at: string | null
          fecha_abono?: string | null
          cuota_id: string | null
          estado: Database["public"]["Enums"]["estado_pago"] | null
          id: string
          monto_pagado: number
          perfil_id: string | null
          updated_at: string | null
          url_voucher: string | null
        }
        Insert: {
          created_at?: string | null
          cuota_id?: string | null
          estado?: Database["public"]["Enums"]["estado_pago"] | null
          id?: string
          monto_pagado: number
          perfil_id?: string | null
          updated_at?: string | null
          url_voucher?: string | null
        }
        Update: {
          created_at?: string | null
          cuota_id?: string | null
          estado?: Database["public"]["Enums"]["estado_pago"] | null
          id?: string
          monto_pagado?: number
          perfil_id?: string | null
          updated_at?: string | null
          url_voucher?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pagos_cuota_id_fkey"
            columns: ["cuota_id"]
            isOneToOne: false
            referencedRelation: "config_cuotas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_perfil_id_fkey"
            columns: ["perfil_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
        ]
      }
      perfiles: {
        Row: {
          activo: boolean
          avatar_url: string | null
          codigo_u: string
          created_at: string | null
          dni: string | null
          es_participante: boolean
          id: string
          nombre_completo: string
          rol: Database["public"]["Enums"]["user_role"] | null
          telefono: string | null
          updated_at: string | null
          username: string | null
        }
        Insert: {
          activo?: boolean
          avatar_url?: string | null
          codigo_u: string
          created_at?: string | null
          dni?: string | null
          es_participante?: boolean
          id?: string
          nombre_completo: string
          rol?: Database["public"]["Enums"]["user_role"] | null
          telefono?: string | null
          updated_at?: string | null
          username?: string | null
        }
        Update: {
          activo?: boolean
          avatar_url?: string | null
          codigo_u?: string
          created_at?: string | null
          dni?: string | null
          es_participante?: boolean
          id?: string
          nombre_completo?: string
          rol?: Database["public"]["Enums"]["user_role"] | null
          telefono?: string | null
          updated_at?: string | null
          username?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      promocion_saldos_cierre: { Row: PromotionClosingBalance; Relationships: [] }
      mesas_resumen: { Row: MesaResumen; Relationships: [] }
    }
    Functions: {
      anular_abono_promocion: { Args: { p_id: string; p_perfil_id: string }; Returns: undefined }
      editar_fecha_abono: {
        Args: { p_tipo: string; p_id: string; p_perfil_id: string; p_fecha: string; p_fecha_anterior: string | null }
        Returns: undefined
      }
      registrar_abono_cierre: {
        Args: { p_id: string; p_perfil_id: string; p_monto: number; p_fecha: string; p_referencia: string; p_voucher_path?: string | null }
        Returns: undefined
      }
      registrar_pago_promocion_y_extras: {
        Args: { p_id: string; p_perfil_id: string; p_monto_promocion: number; p_monto_extras: number; p_fecha: string; p_metodo: string; p_referencia: string; p_voucher_path?: string | null }
        Returns: undefined
      }
      asignar_excedente_extras: {
        Args: { p_perfil_id: string; p_monto: number; p_anterior: number }
        Returns: undefined
      }
      registrar_devolucion_excedente: {
        Args: { p_id: string; p_perfil_id: string; p_monto: number; p_fecha: string; p_referencia: string }
        Returns: undefined
      }
      preparar_mesas_evento: { Args: never; Returns: undefined }
      actualizar_mesa_evento: {
        Args: { p_perfil_id: string; p_version: number; p_extras: number; p_notas: string }
        Returns: undefined
      }
      ceder_cupos_mesa: {
        Args: { p_id: string; p_origen: string; p_destino: string; p_cantidad: number }
        Returns: undefined
      }
      registrar_abono_mesa: {
        Args: { p_id: string; p_perfil_id: string; p_monto: number; p_metodo: string; p_referencia: string }
        Returns: undefined
      }
      registrar_abono_mesa_con_comprobante: {
        Args: { p_id: string; p_perfil_id: string; p_monto: number; p_metodo: string; p_referencia: string; p_voucher_path?: string | null; p_voucher_filename?: string | null; p_voucher_mime_type?: string | null; p_voucher_size?: number | null }
        Returns: undefined
      }
      anular_registro_mesa: { Args: { p_tipo: string; p_id: string }; Returns: undefined }
      asignar_familia_mesa: { Args: { p_objeto: string; p_version: number; p_perfil_id: string | null }; Returns: undefined }
      guardar_invitados_mesa: { Args: { p_perfil_id: string; p_version: number; p_invitados: Json }; Returns: undefined }
      restaurar_distribucion_salon: { Args: Record<PropertyKey, never>; Returns: undefined }
      asignar_invitado_asiento_mesa: { Args: { p_objeto: string; p_posicion: number; p_perfil_id: string; p_invitado_posicion: number; p_version: number }; Returns: undefined }
      guardar_objeto_salon: {
        Args: { p_id: string; p_version: number; p_x: number; p_y: number; p_nombre: string; p_ancho: number; p_alto: number }
        Returns: undefined
      }
      asignar_asiento_mesa: {
        Args: { p_objeto: string; p_posicion: number; p_perfil_id: string | null; p_version: number }
        Returns: undefined
      }
      actualizar_abono_manual: {
        Args: { p_movement_id: string; p_monto: number; p_nota: string }
        Returns: undefined
      }
      eliminar_abono_manual: {
        Args: { p_movement_id: string }
        Returns: string
      }
      es_super_admin: { Args: never; Returns: boolean }
      es_dueno_sistema: { Args: never; Returns: boolean }
      tiene_permiso: { Args: { p_modulo: string; p_accion: string }; Returns: boolean }
      listar_usuarios_sistema: { Args: never; Returns: UsuarioSistema[] }
      registrar_abono_manual: {
        Args: {
          p_created_at: string
          p_cuota_id: string
          p_movement_id: string
          p_monto: number
          p_nota: string
          p_perfil_id: string
          p_voucher_filename?: string
          p_voucher_mime_type?: string
          p_voucher_path?: string
          p_voucher_size?: number
          p_voucher_uploaded_at?: string
        }
        Returns: string
      }
    }
    Enums: {
      estado_pago: "Pendiente" | "Pagado" | "Rechazado"
      user_role:
        | "Presidente"
        | "Secretaria"
        | "Tesorero"
        | "Logistica"
        | "Redes"
        | "Alumno"
        | "Sub Presidente"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      estado_pago: ["Pendiente", "Pagado", "Rechazado"],
      user_role: [
        "Presidente",
        "Secretaria",
        "Tesorero",
        "Logistica",
        "Redes",
        "Alumno",
        "Sub Presidente",
      ],
    },
  },
} as const
