begin;

create function public.registrar_pago_promocion_y_extras(
  p_id uuid,
  p_perfil_id uuid,
  p_monto_promocion numeric,
  p_monto_extras numeric,
  p_fecha date,
  p_metodo text,
  p_referencia text,
  p_voucher_path text default null
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform public.exigir_permiso(array['payments'], 'crear');
  perform public.exigir_permiso(array['mesas'], 'editar');
  perform pg_advisory_xact_lock(20261113, 40);

  if exists (select 1 from public.promocion_abonos_cierre where id = p_id)
     <> exists (select 1 from public.mesa_abonos where id = p_id) then
    raise exception 'La operación ya fue usada para otro abono.';
  end if;

  -- Both entries share an ID. The receipt is stored once, on the closing payment.
  perform public.registrar_abono_cierre(p_id, p_perfil_id, p_monto_promocion,
    p_fecha, p_referencia, p_voucher_path);
  perform public.registrar_abono_mesa_con_comprobante(p_id, p_perfil_id, p_monto_extras,
    p_metodo, p_referencia);
end;
$$;

revoke all on function public.registrar_pago_promocion_y_extras(uuid, uuid, numeric, numeric, date, text, text, text) from public, anon;
grant execute on function public.registrar_pago_promocion_y_extras(uuid, uuid, numeric, numeric, date, text, text, text) to authenticated;

commit;
