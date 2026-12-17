begin;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(20261113, 40);

alter table public.promocion_abonos_cierre add column anulado boolean not null default false;

create or replace view public.promocion_saldos_cierre with (security_invoker = true) as
with inscripciones as (
  select perfil_id, sum(monto) as monto from public.inscripciones group by perfil_id
), pagos as (
  select perfil_id, sum(monto_pagado) as monto from public.pagos
  where estado is distinct from 'Rechazado' group by perfil_id
), cierre as (
  select perfil_id, sum(monto) as monto from public.promocion_abonos_cierre where not anulado group by perfil_id
), extras as (
  select perfil_id, sum(monto) as monto from public.mesa_abonos where not anulado group by perfil_id
), devoluciones as (
  select perfil_id, sum(monto) as monto from public.promocion_devoluciones group by perfil_id
), base as (
  select p.id as perfil_id, p.activo,
    1450::numeric as meta_promocion,
    coalesce(i.monto, 0) + coalesce(h.monto, 0) + coalesce(c.monto, 0) as abonado_promocion,
    coalesce(m.extras_usados, 0) * 40::numeric as costo_extras,
    coalesce(e.monto, 0) as abono_directo_extras,
    coalesce(a.monto, 0) as asignado_extras,
    coalesce(d.monto, 0) as devuelto
  from public.perfiles p
  left join inscripciones i on i.perfil_id = p.id
  left join pagos h on h.perfil_id = p.id
  left join cierre c on c.perfil_id = p.id
  left join public.mesas m on m.perfil_id = p.id
  left join extras e on e.perfil_id = p.id
  left join public.promocion_creditos_extras a on a.perfil_id = p.id
  left join devoluciones d on d.perfil_id = p.id
  where p.es_participante
), limites as (
  select base.*, greatest(abonado_promocion - meta_promocion, 0) as excedente,
    greatest(meta_promocion - abonado_promocion, 0) as saldo_promocion,
    least(greatest(abonado_promocion - meta_promocion - devuelto, 0),
          greatest(costo_extras - abono_directo_extras, 0)) as maximo_asignable
  from base
)
select perfil_id, activo, meta_promocion, abonado_promocion, costo_extras, abono_directo_extras,
  asignado_extras, excedente, saldo_promocion, maximo_asignable,
  least(asignado_extras, maximo_asignable) as aplicado_extras,
  abonado_promocion + abono_directo_extras as total_abonado,
  greatest(costo_extras - abono_directo_extras - least(asignado_extras, maximo_asignable), 0) as saldo_extras,
  greatest(excedente - devuelto, 0) - least(asignado_extras, maximo_asignable) as por_devolver,
  devuelto
from limites;

create or replace view public.mesas_resumen with (security_invoker = true) as
select m.*,
  0::integer as cedidos,
  0::integer as recibidos,
  greatest(20, m.extras_usados) as cupos_extra,
  greatest(20 - m.extras_usados, 0) as disponibles,
  (m.extras_usados * 40)::numeric as costo_extras,
  coalesce(b.abono_directo_extras, 0)::numeric as abonado_extras,
  (m.extras_usados * 40 - coalesce(b.abono_directo_extras, 0) - coalesce(b.aplicado_extras, 0))::numeric as saldo_extras,
  coalesce(s.asignados, 0)::integer as asientos_asignados
from public.mesas m
left join public.promocion_saldos_cierre b on b.perfil_id=m.perfil_id
left join (select perfil_id, count(*) as asignados from public.mesa_asientos group by perfil_id) s on s.perfil_id=m.perfil_id;

create function private.limitar_extras_mesa() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  -- Allow families already above the limit to keep or reduce their registered quantity.
  if new.extras_usados > 20 and (tg_op = 'INSERT' or new.extras_usados > old.extras_usados) then
    raise exception using errcode = '23514', message = 'El máximo es de 20 extras por participante.';
  end if;
  return new;
end;
$$;
revoke all on function private.limitar_extras_mesa() from public, anon, authenticated;

create trigger limitar_extras_mesa before insert or update of extras_usados on public.mesas
  for each row execute function private.limitar_extras_mesa();

create or replace function public.actualizar_mesa_evento(p_perfil_id uuid, p_version integer, p_extras integer, p_notas text)
returns void language plpgsql security invoker set search_path = '' as $$
declare ocupados integer; asiento record;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesion.'; end if;
  perform pg_advisory_xact_lock(20261113, 40);
  delete from public.mesa_asientos where (objeto_id,posicion) in (
    select objeto_id,posicion from public.mesa_asientos where perfil_id=p_perfil_id
    order by objeto_id,posicion offset greatest(p_extras,0)
  );
  update public.mesas set extras_usados=p_extras, notas=p_notas, version=version+1, updated_at=now()
    where perfil_id=p_perfil_id and version=p_version;
  if not found then raise exception 'La familia cambio en otra sesion. Actualiza los datos e intenta de nuevo.'; end if;
  -- Extras can be paid before the physical table has been chosen.
  if not exists(select 1 from public.salon_objetos where perfil_id=p_perfil_id) then return; end if;
  select count(*) into ocupados from public.mesa_asientos where perfil_id=p_perfil_id;
  for asiento in
    select o.id, n.posicion from public.salon_objetos o
    cross join generate_series(1,8) n(posicion)
    join public.salon_objetos familiar on familiar.perfil_id=p_perfil_id
    where o.tipo='mesa_extras' and not exists (
      select 1 from public.mesa_asientos a where a.objeto_id=o.id and a.posicion=n.posicion
    )
    order by power(o.x+90+105*cos(radians(-157.5+(n.posicion-1)*45))-(familiar.x+90),2)
      + power(o.y+90+105*sin(radians(-157.5+(n.posicion-1)*45))-(familiar.y+90),2)
    limit greatest(p_extras-ocupados,0)
  loop
    insert into public.mesa_asientos(objeto_id,posicion,perfil_id) values(asiento.id,asiento.posicion,p_perfil_id);
    ocupados := ocupados+1;
  end loop;
end;
$$;

-- Keep the previous transfers available for audit and stop writes through the retired flow.
revoke insert, update, delete on public.mesa_cesiones from anon, authenticated;
revoke execute on function public.ceder_cupos_mesa(uuid, uuid, uuid, integer) from public, anon, authenticated;

create or replace function private.registrar_abono_cierre(
  p_id uuid, p_perfil_id uuid, p_monto numeric, p_fecha date, p_referencia text, p_voucher_path text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  actual public.promocion_abonos_cierre;
  saldo numeric;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  if p_id is null or p_monto is null or p_monto <= 0 or p_monto > 1450 or p_monto <> round(p_monto, 2)
      or p_fecha is null or p_fecha > (now() at time zone 'America/Lima')::date or p_referencia is null
      or length(p_referencia) > 200 then
    raise exception 'Revisa el importe, la fecha y la referencia del abono.';
  end if;

  perform pg_advisory_xact_lock(20261113, 40);
  select * into actual from public.promocion_abonos_cierre where id = p_id;
  if found then
    if not actual.anulado and actual.perfil_id = p_perfil_id and actual.monto = p_monto and actual.fecha = p_fecha
       and actual.referencia = p_referencia and actual.voucher_path is not distinct from p_voucher_path then return; end if;
    raise exception 'La operación ya fue usada para otro abono.';
  end if;

  select saldo_promocion into saldo from public.promocion_saldos_cierre where perfil_id = p_perfil_id and activo;
  if saldo is null or p_monto > saldo then
    raise exception 'El importe supera el saldo de promoción de un participante activo.';
  end if;

  if p_voucher_path is not null and (
    p_voucher_path not like p_perfil_id::text || '/cierre/' || p_id::text || '/%'
    or not exists (select 1 from storage.objects where bucket_id = 'payment-vouchers' and name = p_voucher_path)
  ) then
    raise exception 'Primero adjunta un comprobante válido.';
  end if;
  insert into public.promocion_abonos_cierre(id, perfil_id, monto, fecha, referencia, voucher_path)
    values (p_id, p_perfil_id, p_monto, p_fecha, p_referencia, p_voucher_path) returning * into actual;
  insert into public.audit_logs(action, entity_type, entity_id, summary, after_data)
    values ('payment.closing.created', 'pago', p_id::text, 'Abono para el cierre de promoción', to_jsonb(actual));
end;
$$;

create function private.anular_abono_promocion(p_id uuid, p_perfil_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actual public.promocion_abonos_cierre;
  saldo public.promocion_saldos_cierre;
  extras_anulados numeric;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  perform public.exigir_permiso(array['payments'], 'eliminar');
  perform pg_advisory_xact_lock(20261113, 40);

  select * into actual from public.promocion_abonos_cierre
  where id = p_id and perfil_id = p_perfil_id for update;
  if not found then raise exception 'No se encontró el abono de promoción.'; end if;
  if actual.anulado then return; end if;

  select * into saldo from public.promocion_saldos_cierre where perfil_id = p_perfil_id;
  if saldo.devuelto > 0 and saldo.abonado_promocion - actual.monto - saldo.meta_promocion < saldo.devuelto then
    raise exception 'Este abono respalda dinero ya devuelto. Revisa primero la devolución registrada en Egresos.';
  end if;

  update public.promocion_abonos_cierre set anulado = true where id = p_id;
  update public.mesa_abonos set anulado = true
    where id = p_id and perfil_id = p_perfil_id and not anulado
    returning monto into extras_anulados;

  insert into public.audit_logs(action, entity_type, entity_id, summary, metadata, before_data, after_data)
    values('payment.closing.annulled', 'promocion_abonos_cierre', p_id::text, 'Abono de promoción anulado',
      jsonb_build_object('perfil_id', p_perfil_id, 'monto_promocion', actual.monto, 'monto_extras', coalesce(extras_anulados, 0)),
      jsonb_build_object('anulado', false), jsonb_build_object('anulado', true));
end;
$$;

create function public.anular_abono_promocion(p_id uuid, p_perfil_id uuid)
returns void language sql security invoker set search_path = '' as $$
  select private.anular_abono_promocion(p_id, p_perfil_id);
$$;
revoke all on function private.anular_abono_promocion(uuid, uuid) from public, anon;
revoke all on function public.anular_abono_promocion(uuid, uuid) from public, anon;
grant execute on function private.anular_abono_promocion(uuid, uuid) to authenticated;
grant execute on function public.anular_abono_promocion(uuid, uuid) to authenticated;

create function private.proteger_fecha_promocion_anulada() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.anulado and new.fecha_abono is distinct from old.fecha_abono then
    raise exception 'Este abono ya está anulado.';
  end if;
  return new;
end;
$$;
revoke all on function private.proteger_fecha_promocion_anulada() from public, anon, authenticated;

create trigger proteger_fecha_promocion_anulada before update of fecha_abono on public.promocion_abonos_cierre
  for each row execute function private.proteger_fecha_promocion_anulada();

-- Date corrections must pass the same payment permissions as the history action.
create or replace function public.proteger_historial_mesas() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_table_name = 'mesa_cesiones' then
    if (to_jsonb(new) - 'anulada') is distinct from (to_jsonb(old) - 'anulada') then
      raise exception 'Una cesion registrada solo se puede anular.';
    end if;
  else
    if (to_jsonb(new) - array['anulado', 'fecha_abono']) is distinct from (to_jsonb(old) - array['anulado', 'fecha_abono']) then
      raise exception 'Un abono registrado conserva su importe y comprobante.';
    end if;
    if new.fecha_abono is distinct from old.fecha_abono then
      perform public.exigir_permiso(array['payments'], 'editar');
      if old.anulado or new.anulado then raise exception 'Este abono ya está anulado.'; end if;
    end if;
  end if;
  return new;
end;
$$;

commit;
