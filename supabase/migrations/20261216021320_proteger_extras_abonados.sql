begin;
set local lock_timeout = '5s';

create function public.proteger_extras_abonados() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(20261113, 40);

  -- Use the effective payment on the current quantity, before the change can
  -- lower the portion covered by an existing promotion credit.
  if exists (
    select 1 from public.promocion_saldos_cierre saldo
    where saldo.perfil_id = old.perfil_id
      and (saldo.abono_directo_extras + saldo.aplicado_extras) * old.extras_usados
        > saldo.costo_extras * new.extras_usados
  ) then
    raise exception using errcode = '23514', message = 'Hay abonos registrados para esos extras. Conserva los cupos abonados.';
  end if;

  return new;
end;
$$;

revoke all on function public.proteger_extras_abonados() from public, anon, authenticated;
create trigger proteger_extras_abonados
before update of extras_usados on public.mesas for each row
when (new.extras_usados < old.extras_usados)
execute function public.proteger_extras_abonados();

commit;
