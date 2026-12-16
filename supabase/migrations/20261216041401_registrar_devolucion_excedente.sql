begin;
set local lock_timeout = '5s';

create table public.promocion_devoluciones (
  id uuid primary key,
  perfil_id uuid not null references public.perfiles(id) on delete restrict,
  monto numeric(12,2) not null check (monto > 0),
  fecha date not null,
  referencia text not null check (length(referencia) <= 200),
  created_at timestamptz not null default now(),
  foreign key (id) references public.egresos(id) on delete restrict,
  foreign key (id) references public.abonos_egresos(id) on delete restrict
);

create index promocion_devoluciones_perfil_idx on public.promocion_devoluciones(perfil_id);
alter table public.promocion_devoluciones enable row level security;
revoke all on public.promocion_devoluciones from public, anon, authenticated;
grant select on public.promocion_devoluciones to authenticated;
create policy consultar_devoluciones_promocion on public.promocion_devoluciones
  for select to authenticated using (
    (select public.tiene_permiso('payments', 'ver'))
    or (select public.tiene_permiso('mesas', 'ver'))
  );

create or replace view public.promocion_saldos_cierre with (security_invoker = true) as
with inscripciones as (
  select perfil_id, sum(monto) as monto from public.inscripciones group by perfil_id
), pagos as (
  select perfil_id, sum(monto_pagado) as monto from public.pagos
  where estado is distinct from 'Rechazado' group by perfil_id
), cierre as (
  select perfil_id, sum(monto) as monto from public.promocion_abonos_cierre group by perfil_id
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

create function private.proteger_egreso_devolucion()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  anterior uuid;
  nuevo uuid;
begin
  if tg_table_name = 'egresos' then
    anterior := old.id;
  else
    if tg_op <> 'INSERT' then anterior := old.egreso_id; end if;
    if tg_op <> 'DELETE' then nuevo := new.egreso_id; end if;
  end if;

  if exists (select 1 from public.promocion_devoluciones where id in (anterior, nuevo)) then
    raise exception 'Este egreso está vinculado a una devolución registrada en Pagos.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.proteger_egreso_devolucion() from public, anon, authenticated;

create trigger proteger_egreso_devolucion
  before update or delete on public.egresos
  for each row execute function private.proteger_egreso_devolucion();
create trigger proteger_egreso_devolucion
  before insert or update or delete on public.abonos_egresos
  for each row execute function private.proteger_egreso_devolucion();

create function private.registrar_devolucion_excedente(
  p_id uuid, p_perfil_id uuid, p_monto numeric, p_fecha date, p_referencia text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  actual public.promocion_devoluciones;
  saldo public.promocion_saldos_cierre;
  nombre text;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  perform public.exigir_permiso(array['payments'], 'editar');
  perform public.exigir_permiso(array['expenses'], 'crear');

  if p_id is null or p_perfil_id is null or p_monto is null or p_monto <= 0 or p_monto <> round(p_monto, 2)
     or p_fecha is null or not isfinite(p_fecha) or p_fecha > (now() at time zone 'America/Lima')::date
     or p_referencia is null or length(p_referencia) > 200 then
    raise exception 'Revisa el importe, la fecha y la referencia de la devolución.';
  end if;

  perform pg_advisory_xact_lock(20261113, 40);
  select * into actual from public.promocion_devoluciones where id = p_id;
  if found then
    if (actual.perfil_id, actual.monto, actual.fecha, actual.referencia)
         is distinct from (p_perfil_id, p_monto, p_fecha, p_referencia) then
      raise exception 'El registro ya existe con datos distintos.';
    end if;
    return;
  end if;

  select * into saldo from public.promocion_saldos_cierre where perfil_id = p_perfil_id;
  if not found or p_monto > saldo.por_devolver then
    raise exception 'El importe supera el saldo por devolver disponible.';
  end if;
  select nombre_completo into strict nombre from public.perfiles where id = p_perfil_id;

  insert into public.egresos(id, perfil_id, monto, concepto, categoria, estado, fecha_programada, descripcion)
    values(p_id, p_perfil_id, p_monto, 'Devolución a ' || nombre, 'Devolución', 'Pagado', p_fecha, nullif(p_referencia, ''));
  insert into public.abonos_egresos(id, egreso_id, monto_abono, fecha_pago)
    values(p_id, p_id, p_monto, p_fecha::timestamp at time zone 'America/Lima');
  insert into public.promocion_devoluciones(id, perfil_id, monto, fecha, referencia)
    values(p_id, p_perfil_id, p_monto, p_fecha, p_referencia);

  insert into public.audit_logs(action, entity_type, entity_id, summary, metadata, before_data, after_data)
    values('payment.surplus.refunded', 'egreso', p_id::text, 'Devolución de excedente de promoción',
      jsonb_build_object('perfil_id', p_perfil_id, 'monto', p_monto, 'fecha', p_fecha),
      jsonb_build_object('por_devolver', saldo.por_devolver),
      jsonb_build_object('por_devolver', saldo.por_devolver - p_monto));
end;
$$;

create function public.registrar_devolucion_excedente(
  p_id uuid, p_perfil_id uuid, p_monto numeric, p_fecha date, p_referencia text
) returns void language sql set search_path = '' as $$
  select private.registrar_devolucion_excedente(p_id, p_perfil_id, p_monto, p_fecha, p_referencia);
$$;

revoke all on function private.registrar_devolucion_excedente(uuid, uuid, numeric, date, text) from public, anon;
revoke all on function public.registrar_devolucion_excedente(uuid, uuid, numeric, date, text) from public, anon;
grant execute on function private.registrar_devolucion_excedente(uuid, uuid, numeric, date, text) to authenticated;
grant execute on function public.registrar_devolucion_excedente(uuid, uuid, numeric, date, text) to authenticated;

commit;
