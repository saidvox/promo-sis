-- Permisos por modulo y por usuario.
-- El dueño del sistema (mesa_cuentas_sistema.es_owner) siempre tiene acceso total
-- y es el unico que puede cambiar permisos. Para los demas, cada escritura se valida
-- en la base de datos con triggers, de modo que ocultar botones no sea la unica defensa.
begin;
set local lock_timeout = '5s';

-- 1. Dueño del sistema ---------------------------------------------------------
create or replace function public.es_dueno_sistema() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.mesa_cuentas_sistema c
    where c.user_id = (select auth.uid()) and c.es_owner
  );
$$;
revoke all on function public.es_dueno_sistema() from public, anon;
grant execute on function public.es_dueno_sistema() to authenticated;

-- 2. Tabla de permisos ---------------------------------------------------------
create table public.permisos_modulos (
  user_id uuid not null references auth.users(id) on delete cascade,
  modulo text not null check (modulo in
    ('dashboard','students','payments','mesas','expenses','activities','settings','audit')),
  puede_ver boolean not null default true,
  puede_crear boolean not null default false,
  puede_editar boolean not null default false,
  puede_eliminar boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users(id) on delete set null,
  primary key (user_id, modulo),
  constraint permisos_requieren_ver
    check (puede_ver or not (puede_crear or puede_editar or puede_eliminar))
);
comment on table public.permisos_modulos is
  'Acciones permitidas por usuario y modulo. Sin fila: solo lectura. El dueño del sistema siempre tiene acceso total.';

alter table public.permisos_modulos enable row level security;
create policy "Ver permisos propios o todos si es dueño" on public.permisos_modulos
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.es_dueno_sistema()));
create policy "Solo el dueño crea permisos" on public.permisos_modulos
  for insert to authenticated with check ((select public.es_dueno_sistema()));
create policy "Solo el dueño cambia permisos" on public.permisos_modulos
  for update to authenticated
  using ((select public.es_dueno_sistema())) with check ((select public.es_dueno_sistema()));
create policy "Solo el dueño quita permisos" on public.permisos_modulos
  for delete to authenticated using ((select public.es_dueno_sistema()));
revoke all on public.permisos_modulos from public, anon, authenticated;
grant select, insert, update, delete on public.permisos_modulos to authenticated;

create or replace function public.registrar_cambio_permiso() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
revoke all on function public.registrar_cambio_permiso() from public, anon, authenticated;
create trigger registrar_cambio_permiso before insert or update on public.permisos_modulos
  for each row execute function public.registrar_cambio_permiso();

create or replace function public.auditar_permisos_modulos() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is not null then
    insert into public.audit_logs(action, entity_type, entity_id, summary, before_data, after_data)
    values (
      'permisos.' || lower(tg_op), 'permiso',
      coalesce(to_jsonb(new)->>'user_id', to_jsonb(old)->>'user_id'),
      'Cambio de permisos del modulo ' || coalesce(to_jsonb(new)->>'modulo', to_jsonb(old)->>'modulo'),
      case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
      case when tg_op <> 'DELETE' then to_jsonb(new) end
    );
  end if;
  return null;
end;
$$;
revoke all on function public.auditar_permisos_modulos() from public, anon, authenticated;
create trigger auditar_permisos_modulos after insert or update or delete on public.permisos_modulos
  for each row execute function public.auditar_permisos_modulos();

-- 3. Consulta de permisos -----------------------------------------------------
create or replace function public.tiene_permiso(p_modulo text, p_accion text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when (select auth.uid()) is null then false
    when public.es_dueno_sistema() then true
    else coalesce(
      (select case p_accion
          when 'ver' then pm.puede_ver
          when 'crear' then pm.puede_crear
          when 'editar' then pm.puede_editar
          when 'eliminar' then pm.puede_eliminar
          else false end
        from public.permisos_modulos pm
        where pm.user_id = (select auth.uid()) and pm.modulo = p_modulo),
      p_accion = 'ver')
  end;
$$;
revoke all on function public.tiene_permiso(text, text) from public, anon;
grant execute on function public.tiene_permiso(text, text) to authenticated;

create or replace function public.exigir_permiso(p_modulos text[], p_accion text) returns void
language plpgsql stable security invoker set search_path = '' as $$
declare v_modulo text;
begin
  foreach v_modulo in array p_modulos loop
    if public.tiene_permiso(v_modulo, p_accion) then return; end if;
  end loop;
  raise exception using errcode = '42501',
    message = 'No tienes permiso para realizar esta accion. Pide acceso al administrador del sistema.';
end;
$$;
revoke all on function public.exigir_permiso(text[], text) from public, anon;
grant execute on function public.exigir_permiso(text[], text) to authenticated;

-- 4. Validacion de escrituras --------------------------------------------------
-- Argumentos del trigger: modulos que pueden escribir la tabla. Un argumento con
-- forma 'modulo:accion' fija la accion requerida sin importar la operacion.
create or replace function public.exigir_permiso_modulo() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  v_accion text := case tg_op when 'INSERT' then 'crear' when 'UPDATE' then 'editar' else 'eliminar' end;
  v_argumento text;
  v_permitido boolean := false;
begin
  -- Operaciones internas del backend y de funciones del sistema.
  if current_user in ('postgres','supabase_admin','service_role') or auth.uid() is null then
    v_permitido := true;
  -- Cada persona puede completar su propio perfil (usuario, foto).
  elsif tg_table_name = 'perfiles' and tg_op <> 'DELETE'
     and (to_jsonb(new)->>'id')::uuid = auth.uid() then
    v_permitido := true;
  else
    foreach v_argumento in array tg_argv loop
      if public.tiene_permiso(split_part(v_argumento, ':', 1),
                              coalesce(nullif(split_part(v_argumento, ':', 2), ''), v_accion)) then
        v_permitido := true;
        exit;
      end if;
    end loop;
  end if;
  if not v_permitido then
    raise exception using errcode = '42501',
      message = 'No tienes permiso para modificar este modulo. Solo puedes ver la informacion.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.exigir_permiso_modulo() from public, anon, authenticated;

create trigger exigir_permiso before insert or update or delete on public.perfiles
  for each row execute function public.exigir_permiso_modulo('students');
create trigger exigir_permiso before insert or update or delete on public.inscripciones
  for each row execute function public.exigir_permiso_modulo('payments');
create trigger exigir_permiso before insert or update or delete on public.pagos
  for each row execute function public.exigir_permiso_modulo('payments', 'activities');
create trigger exigir_permiso before insert or update or delete on public.pago_movimientos
  for each row execute function public.exigir_permiso_modulo('payments', 'activities');
create trigger exigir_permiso before insert or update or delete on public.egresos
  for each row execute function public.exigir_permiso_modulo('expenses');
create trigger exigir_permiso before insert or update or delete on public.abonos_egresos
  for each row execute function public.exigir_permiso_modulo('expenses');
create trigger exigir_permiso before insert or update or delete on public.actividades
  for each row execute function public.exigir_permiso_modulo('activities');
create trigger exigir_permiso before insert or update or delete on public.actividad_grupos
  for each row execute function public.exigir_permiso_modulo('activities');
create trigger exigir_permiso before insert or update or delete on public.actividad_participantes
  for each row execute function public.exigir_permiso_modulo('activities');
create trigger exigir_permiso before insert or update or delete on public.config_cuotas
  for each row execute function public.exigir_permiso_modulo('settings');

-- Mesas: una sola accion, "gestionar" (editar), cubre asignar, quitar, extras,
-- cesiones, invitados y pagos de extras.
create trigger exigir_permiso before insert or update or delete on public.mesas
  for each row execute function public.exigir_permiso_modulo('mesas:editar');
create trigger exigir_permiso before insert or update or delete on public.salon_objetos
  for each row execute function public.exigir_permiso_modulo('mesas:editar');
create trigger exigir_permiso before insert or update or delete on public.mesa_asientos
  for each row execute function public.exigir_permiso_modulo('mesas:editar');
create trigger exigir_permiso before insert or update or delete on public.mesa_cesiones
  for each row execute function public.exigir_permiso_modulo('mesas:editar');
create trigger exigir_permiso before insert or update or delete on public.mesa_abonos
  for each row execute function public.exigir_permiso_modulo('mesas:editar');
create trigger exigir_permiso before insert or update or delete on public.mesa_invitados
  for each row execute function public.exigir_permiso_modulo('mesas:editar');
create trigger exigir_permiso before insert or update or delete on public.mesa_invitados_versiones
  for each row execute function public.exigir_permiso_modulo('mesas:editar');

-- La proteccion anterior (solo el titular o el owner) pasa a depender del permiso de mesas.
create or replace function public.puede_gestionar_familia_mesa(p_perfil_id uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select public.tiene_permiso('mesas', 'editar');
$$;

-- Preparar el plano es una tarea del sistema que corre al abrir Mesas, incluso en solo lectura.
alter function public.preparar_mesas_evento() security definer;
revoke all on function public.preparar_mesas_evento() from public, anon;
grant execute on function public.preparar_mesas_evento() to authenticated;

-- Funciones de pagos que escriben con privilegios elevados.
create or replace function public.registrar_abono_cierre(p_id uuid, p_perfil_id uuid, p_monto numeric,
  p_fecha date, p_referencia text, p_voucher_path text default null) returns void
language sql set search_path = '' as $$
  select public.exigir_permiso(array['payments'], 'crear');
  select private.registrar_abono_cierre(p_id, p_perfil_id, p_monto, p_fecha, p_referencia, p_voucher_path);
$$;
create or replace function public.asignar_excedente_extras(p_perfil_id uuid, p_monto numeric, p_anterior numeric)
returns void language sql set search_path = '' as $$
  select public.exigir_permiso(array['payments', 'mesas'], 'editar');
  select private.asignar_excedente_extras(p_perfil_id, p_monto, p_anterior);
$$;

-- 5. Lista de usuarios para el panel del dueño --------------------------------
create or replace function public.listar_usuarios_sistema()
returns table (user_id uuid, email text, nombre_completo text, username text, rol text,
  ultimo_ingreso timestamptz, creado timestamptz, es_dueno boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_dueno_sistema() then
    raise exception using errcode = '42501', message = 'Solo el administrador del sistema puede ver esta lista.';
  end if;
  return query
    select u.id, u.email::text, p.nombre_completo::text, p.username::text, p.rol::text,
      u.last_sign_in_at::timestamptz, u.created_at::timestamptz, coalesce(c.es_owner, false)
    from auth.users u
    left join public.perfiles p on p.id = u.id
    left join public.mesa_cuentas_sistema c on c.user_id = u.id
    order by coalesce(c.es_owner, false) desc, coalesce(p.nombre_completo::text, u.email::text);
end;
$$;
revoke all on function public.listar_usuarios_sistema() from public, anon;
grant execute on function public.listar_usuarios_sistema() to authenticated;

-- 6. Permisos iniciales --------------------------------------------------------
-- Se conserva el acceso que ya tenian todos, salvo Mesas: ahi solo ven, excepto Tracy.
insert into public.permisos_modulos (user_id, modulo, puede_ver, puede_crear, puede_editar, puede_eliminar, updated_by)
select u.id, m.modulo, true,
  m.escritura and m.modulo <> 'mesas',
  m.escritura and (m.modulo <> 'mesas' or p.username = 'tracy.gonzales'),
  m.escritura and m.modulo <> 'mesas',
  null
from auth.users u
left join public.perfiles p on p.id = u.id
cross join (values ('dashboard', false), ('students', true), ('payments', true), ('mesas', true),
  ('expenses', true), ('activities', true), ('settings', true), ('audit', false)) as m(modulo, escritura)
where not exists (select 1 from public.mesa_cuentas_sistema c where c.user_id = u.id and c.es_owner);

commit;
