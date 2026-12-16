begin;
set local lock_timeout = '5s';

alter table public.inscripciones add column fecha_abono date;
alter table public.pagos add column fecha_abono date;
alter table public.pago_movimientos add column fecha_abono date;
alter table public.promocion_abonos_cierre add column fecha_abono date;
alter table public.mesa_abonos add column fecha_abono date;

create function private.editar_fecha_abono(
  p_tipo text, p_id uuid, p_perfil_id uuid, p_fecha date, p_fecha_anterior date
) returns void language plpgsql security definer set search_path = '' as $$
declare
  anterior date;
  tabla text;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  perform public.exigir_permiso(array['payments'], 'editar');

  if p_id is null or p_perfil_id is null or p_fecha is null or not isfinite(p_fecha)
    or p_fecha > (now() at time zone 'America/Lima')::date then
    raise exception 'Elige una fecha de abono válida que no sea futura.';
  end if;

  case p_tipo
    when 'inscripcion' then
      tabla := 'inscripciones';
      select coalesce(i.fecha_abono, (i.created_at at time zone 'America/Lima')::date)
        into anterior
      from public.inscripciones i
      where i.id = p_id and i.perfil_id = p_perfil_id and i.monto > 0
      for update;
    when 'movimiento' then
      tabla := 'pago_movimientos';
      select coalesce(m.fecha_abono, (m.created_at at time zone 'America/Lima')::date)
        into anterior
      from public.pago_movimientos m
      join public.pagos p on p.id = m.pago_id and p.perfil_id = m.perfil_id
      where m.id = p_id and m.perfil_id = p_perfil_id and m.origen = 'manual'
        and not m.es_ajuste_historico and m.monto > 0 and p.estado is distinct from 'Rechazado'
      for update of m;
    when 'historico' then
      tabla := 'pagos';
      select coalesce(p.fecha_abono, (p.created_at at time zone 'America/Lima')::date)
        into anterior
      from public.pagos p
      where p.id = p_id and p.perfil_id = p_perfil_id and p.estado is distinct from 'Rechazado'
        and p.monto_pagado > 0 and (
          p.monto_pagado > coalesce((select sum(m.monto) from public.pago_movimientos m where m.pago_id = p.id), 0)
          or exists (
            select 1 from public.pago_movimientos m where m.pago_id = p.id
              and m.es_ajuste_historico and m.origen = 'manual' and m.monto > 0
          )
        )
      for update;
    when 'cierre' then
      tabla := 'promocion_abonos_cierre';
      select coalesce(c.fecha_abono, c.fecha) into anterior
      from public.promocion_abonos_cierre c
      where c.id = p_id and c.perfil_id = p_perfil_id and c.monto > 0
      for update;
    when 'extras' then
      tabla := 'mesa_abonos';
      select coalesce(e.fecha_abono, (e.created_at at time zone 'America/Lima')::date)
        into anterior
      from public.mesa_abonos e
      where e.id = p_id and e.perfil_id = p_perfil_id and not e.anulado and e.monto > 0
        and not exists (
          select 1 from public.promocion_abonos_cierre c where c.id = e.id and c.perfil_id = e.perfil_id
        )
      for update;
    else
      raise exception 'Selecciona un tipo de abono válido.';
  end case;

  if not found then raise exception 'Este abono ya no está disponible para editar.'; end if;
  if anterior = p_fecha then return; end if;
  if anterior is distinct from p_fecha_anterior then
    raise exception 'La fecha cambió desde que abriste el abono. Revisa la fecha actual.';
  end if;

  -- Only the fixed table names in the case above can reach this statement.
  execute format('update public.%I set fecha_abono = $1 where id = $2 and perfil_id = $3', tabla)
    using p_fecha, p_id, p_perfil_id;

  insert into public.audit_logs(action, entity_type, entity_id, summary, metadata, before_data, after_data)
    values('payment.date_updated', tabla, p_id::text, 'Fecha de abono actualizada',
      jsonb_build_object('perfil_id', p_perfil_id),
      jsonb_build_object('fecha', anterior), jsonb_build_object('fecha', p_fecha));
end;
$$;

create function public.editar_fecha_abono(
  p_tipo text, p_id uuid, p_perfil_id uuid, p_fecha date, p_fecha_anterior date
) returns void language sql security invoker set search_path = '' as $$
  select private.editar_fecha_abono(p_tipo, p_id, p_perfil_id, p_fecha, p_fecha_anterior);
$$;

revoke all on function private.editar_fecha_abono(text, uuid, uuid, date, date) from public, anon;
revoke all on function public.editar_fecha_abono(text, uuid, uuid, date, date) from public, anon;
grant execute on function private.editar_fecha_abono(text, uuid, uuid, date, date) to authenticated;
grant execute on function public.editar_fecha_abono(text, uuid, uuid, date, date) to authenticated;

commit;
