begin;
set local lock_timeout = '5s';

create table public.promocion_abonos_cierre (
  id uuid primary key,
  perfil_id uuid not null references public.perfiles(id) on delete restrict,
  monto numeric(12,2) not null check (monto > 0 and monto <= 1450),
  fecha date not null default (now() at time zone 'America/Lima')::date,
  referencia text not null default '' check (length(referencia) <= 200),
  voucher_path text check (voucher_path like perfil_id::text || '/cierre/' || id::text || '/%'),
  created_at timestamptz not null default now()
);
create index promocion_abonos_cierre_perfil_idx on public.promocion_abonos_cierre(perfil_id);

create table public.promocion_creditos_extras (
  perfil_id uuid primary key references public.mesas(perfil_id) on delete restrict,
  monto numeric(12,2) not null check (monto between 0 and 20000)
);

alter table public.promocion_abonos_cierre enable row level security;
alter table public.promocion_creditos_extras enable row level security;
create policy "Consultar abonos del cierre" on public.promocion_abonos_cierre for select to authenticated using (true);
create policy "Consultar asignaciones a extras" on public.promocion_creditos_extras for select to authenticated using (true);
revoke all on public.promocion_abonos_cierre, public.promocion_creditos_extras from public, anon, authenticated;
grant select on public.promocion_abonos_cierre, public.promocion_creditos_extras to authenticated;

-- pagos ya incluye los movimientos y beneficios históricos. Se suma una sola vez.
create view public.promocion_saldos_cierre with (security_invoker = true) as
with inscripciones as (
  select perfil_id, sum(monto) as monto from public.inscripciones group by perfil_id
), pagos as (
  select perfil_id, sum(monto_pagado) as monto from public.pagos
  where estado is distinct from 'Rechazado' group by perfil_id
), cierre as (
  select perfil_id, sum(monto) as monto from public.promocion_abonos_cierre group by perfil_id
), extras as (
  select perfil_id, sum(monto) as monto from public.mesa_abonos where not anulado group by perfil_id
), base as (
  select p.id as perfil_id, p.activo,
    1450::numeric as meta_promocion,
    coalesce(i.monto, 0) + coalesce(h.monto, 0) + coalesce(c.monto, 0) as abonado_promocion,
    coalesce(m.extras_usados, 0) * 40::numeric as costo_extras,
    coalesce(e.monto, 0) as abono_directo_extras,
    coalesce(a.monto, 0) as asignado_extras
  from public.perfiles p
  left join inscripciones i on i.perfil_id = p.id
  left join pagos h on h.perfil_id = p.id
  left join cierre c on c.perfil_id = p.id
  left join public.mesas m on m.perfil_id = p.id
  left join extras e on e.perfil_id = p.id
  left join public.promocion_creditos_extras a on a.perfil_id = p.id
  where p.es_participante
), limites as (
  select base.*, greatest(abonado_promocion - meta_promocion, 0) as excedente,
    greatest(meta_promocion - abonado_promocion, 0) as saldo_promocion,
    least(greatest(abonado_promocion - meta_promocion, 0),
          greatest(costo_extras - abono_directo_extras, 0)) as maximo_asignable
  from base
)
select limites.*, least(asignado_extras, maximo_asignable) as aplicado_extras,
  abonado_promocion + abono_directo_extras as total_abonado,
  greatest(costo_extras - abono_directo_extras - least(asignado_extras, maximo_asignable), 0) as saldo_extras,
  excedente - least(asignado_extras, maximo_asignable) as por_devolver
from limites;

revoke all on public.promocion_saldos_cierre from public, anon, authenticated;
grant select on public.promocion_saldos_cierre to authenticated;

-- Conserva la validación del abono directo y descuenta el crédito efectivo al cobrar extras.
create or replace view public.mesas_resumen with (security_invoker = true) as
select m.*,
  coalesce(c.cedidos, 0)::integer as cedidos,
  coalesce(r.recibidos, 0)::integer as recibidos,
  (2 + coalesce(r.recibidos, 0) - coalesce(c.cedidos, 0))::integer as cupos_extra,
  (2 + coalesce(r.recibidos, 0) - coalesce(c.cedidos, 0) - m.extras_usados)::integer as disponibles,
  (m.extras_usados * 40)::numeric as costo_extras,
  coalesce(b.abono_directo_extras, 0)::numeric as abonado_extras,
  (m.extras_usados * 40 - coalesce(b.abono_directo_extras, 0) - coalesce(b.aplicado_extras, 0))::numeric as saldo_extras,
  coalesce(s.asignados, 0)::integer as asientos_asignados
from public.mesas m
left join (select origen_id, sum(cantidad) as cedidos from public.mesa_cesiones where not anulada group by origen_id) c on c.origen_id=m.perfil_id
left join (select destino_id, sum(cantidad) as recibidos from public.mesa_cesiones where not anulada group by destino_id) r on r.destino_id=m.perfil_id
left join public.promocion_saldos_cierre b on b.perfil_id=m.perfil_id
left join (select perfil_id, count(*) as asignados from public.mesa_asientos group by perfil_id) s on s.perfil_id=m.perfil_id;

create schema if not exists private;
grant usage on schema private to authenticated;

create function private.registrar_abono_cierre(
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
    if actual.perfil_id = p_perfil_id and actual.monto = p_monto and actual.fecha = p_fecha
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

create function private.asignar_excedente_extras(p_perfil_id uuid, p_monto numeric, p_anterior numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare
  saldo public.promocion_saldos_cierre;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  perform pg_advisory_xact_lock(20261113, 40);
  select * into saldo from public.promocion_saldos_cierre where perfil_id = p_perfil_id and activo;
  if not found then raise exception 'Selecciona un participante activo.'; end if;
  if p_monto is null or p_monto < 0 or p_monto > saldo.maximo_asignable or p_monto <> round(p_monto, 2) then
    raise exception 'El importe supera el excedente disponible o el costo sin abonar de los extras.';
  end if;
  if saldo.asignado_extras = p_monto then return; end if;
  if saldo.asignado_extras is distinct from p_anterior then
    raise exception 'La asignación cambió. Abre el detalle otra vez.';
  end if;

  insert into public.promocion_creditos_extras(perfil_id, monto) values(p_perfil_id, p_monto)
    on conflict (perfil_id) do update set monto = excluded.monto;
  insert into public.audit_logs(action, entity_type, entity_id, summary, before_data, after_data)
    values ('payment.extras.allocated', 'mesa', p_perfil_id::text, 'Asignación de excedente a extras',
      jsonb_build_object('monto', saldo.asignado_extras), jsonb_build_object('monto', p_monto));
end;
$$;

revoke all on function private.registrar_abono_cierre(uuid, uuid, numeric, date, text, text) from public, anon;
revoke all on function private.asignar_excedente_extras(uuid, numeric, numeric) from public, anon;
grant execute on function private.registrar_abono_cierre(uuid, uuid, numeric, date, text, text) to authenticated;
grant execute on function private.asignar_excedente_extras(uuid, numeric, numeric) to authenticated;

create function public.registrar_abono_cierre(
  p_id uuid, p_perfil_id uuid, p_monto numeric, p_fecha date, p_referencia text, p_voucher_path text default null
) returns void language sql security invoker set search_path = '' as $$
  select private.registrar_abono_cierre(p_id, p_perfil_id, p_monto, p_fecha, p_referencia, p_voucher_path);
$$;

create function public.asignar_excedente_extras(p_perfil_id uuid, p_monto numeric, p_anterior numeric)
returns void language sql security invoker set search_path = '' as $$
  select private.asignar_excedente_extras(p_perfil_id, p_monto, p_anterior);
$$;

revoke all on function public.registrar_abono_cierre(uuid, uuid, numeric, date, text, text) from public, anon;
revoke all on function public.asignar_excedente_extras(uuid, numeric, numeric) from public, anon;
grant execute on function public.registrar_abono_cierre(uuid, uuid, numeric, date, text, text) to authenticated;
grant execute on function public.asignar_excedente_extras(uuid, numeric, numeric) to authenticated;
commit;
