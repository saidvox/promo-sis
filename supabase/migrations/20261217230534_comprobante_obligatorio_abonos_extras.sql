begin;
set local lock_timeout = '5s';

create function private.exigir_comprobante_abono_extra() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  comprobante text := new.voucher_path;
begin
  -- A combined payment stores its receipt on the promotion entry with the same ID.
  if comprobante is null then
    select cierre.voucher_path into comprobante
      from public.promocion_abonos_cierre as cierre
      where cierre.id = new.id and cierre.perfil_id = new.perfil_id and not cierre.anulado;
  end if;

  if not exists (
    select 1 from storage.objects
      where bucket_id = 'payment-vouchers' and name = comprobante
  ) then
    raise exception 'Adjunta la imagen del comprobante para registrar el pago de extras.';
  end if;

  return new;
end;
$$;

revoke all on function private.exigir_comprobante_abono_extra() from public, anon, authenticated;

create trigger exigir_comprobante_abono_extra before insert on public.mesa_abonos
  for each row execute function private.exigir_comprobante_abono_extra();

commit;
