begin;
set local lock_timeout = '5s';

create function private.limitar_plazo_anulacion_abono() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.anulado and not old.anulado
    and (old.created_at at time zone 'America/Lima')::date
      is distinct from (clock_timestamp() at time zone 'America/Lima')::date then
    raise exception 'Solo puedes anular un pago el día en que se registró (hora de Perú).';
  end if;
  return new;
end;
$$;

revoke all on function private.limitar_plazo_anulacion_abono() from public, anon, authenticated;

create trigger limitar_plazo_anulacion_abono before update of anulado on public.promocion_abonos_cierre
  for each row execute function private.limitar_plazo_anulacion_abono();
create trigger limitar_plazo_anulacion_abono before update of anulado on public.mesa_abonos
  for each row execute function private.limitar_plazo_anulacion_abono();

commit;
