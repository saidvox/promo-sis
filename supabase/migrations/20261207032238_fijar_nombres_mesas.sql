begin;
set local lock_timeout = '5s';

create function public.proteger_nombre_mesa()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.tipo in ('mesa_familiar', 'mesa_extras') and new.nombre is distinct from old.nombre then
    raise exception 'La mesa conserva su nombre. Asigna la familia desde el plano.';
  end if;
  return new;
end;
$$;

revoke all on function public.proteger_nombre_mesa() from public, anon, authenticated;
create trigger proteger_nombre_mesa
before update of nombre on public.salon_objetos
for each row execute function public.proteger_nombre_mesa();

commit;
