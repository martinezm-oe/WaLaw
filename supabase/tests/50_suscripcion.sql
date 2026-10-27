-- Suscripción con fecha de vencimiento (migración 20261027000005).
\set ON_ERROR_STOP on

create or replace function pg_temp.esperar(condicion boolean, mensaje text) returns void language plpgsql as $$
begin
  if not condicion then raise exception 'FALLÓ: %', mensaje; end if;
  raise notice 'ok  %', mensaje;
end $$;

insert into public.organizaciones (id, nombre, estado_suscripcion, suscripcion_hasta) values
  ('00000000-0000-0000-0000-0000000000f1', 'Pagó hasta hoy',   'activa', (now() at time zone 'America/Bogota')::date),
  ('00000000-0000-0000-0000-0000000000f2', 'Se le venció ayer', 'activa', (now() at time zone 'America/Bogota')::date - 1),
  ('00000000-0000-0000-0000-0000000000f3', 'Sin vencimiento',   'activa', null),
  ('00000000-0000-0000-0000-0000000000f4', 'Suspendido',        'vencida', null);

select pg_temp.esperar(public.organizacion_activa('00000000-0000-0000-0000-0000000000f1'), 'activo hasta hoy: hoy todavía se vigila');
select pg_temp.esperar(not public.organizacion_activa('00000000-0000-0000-0000-0000000000f2'), 'vencido ayer: el robot ya no lo consulta');
select pg_temp.esperar(public.organizacion_activa('00000000-0000-0000-0000-0000000000f3'), 'activo sin fecha: no vence');
select pg_temp.esperar(not public.organizacion_activa('00000000-0000-0000-0000-0000000000f4'), 'suspendido: no se vigila');

-- Ningún admin puede ponerse una fecha de vencimiento desde la app
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); end $$;
set role authenticated;
do $$ begin
  update public.organizaciones set suscripcion_hasta = '2099-12-31';
  raise exception 'FALLÓ: un admin se extendió la suscripción';
exception when insufficient_privilege then
  raise notice 'ok  nadie se extiende la suscripción desde la app';
end $$;
reset role;

delete from public.organizaciones where id::text like '00000000-0000-0000-0000-0000000000f%';
\echo SUSCRIPCIÓN OK
