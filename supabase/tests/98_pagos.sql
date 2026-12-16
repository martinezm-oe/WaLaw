-- Pagos (migración 20261216000015). Datos del dueño: ningún usuario del bufete los ve ni los escribe.
\set ON_ERROR_STOP on

create or replace function pg_temp.como(usuario uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(usuario::text, ''), false);
  if usuario is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;
create or replace function pg_temp.esperar(condicion boolean, mensaje text) returns void language plpgsql as $$
begin
  if not condicion then raise exception 'FALLÓ: %', mensaje; end if;
  raise notice 'ok  %', mensaje;
end $$;

-- La llave de servicio (el panel del dueño) sí puede registrar pagos
reset role;
insert into public.pagos (organizacion_id, monto, meses, medio, plan, vence_hasta)
select id, 349000, 3, 'transferencia', 'profesional', current_date + 90 from public.organizaciones limit 1;
select pg_temp.esperar((select count(*) from public.pagos) = 1, 'la llave de servicio registra un pago');

-- Una abogada (usuario normal) NO ve ni escribe pagos
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
do $$ begin
  perform count(*) from public.pagos;
  raise exception 'FALLÓ: un usuario pudo leer los pagos';
exception when insufficient_privilege then
  raise notice 'ok  un usuario del bufete no ve los pagos';
end $$;
do $$ begin
  insert into public.pagos (organizacion_id, monto) values ((select id from public.organizaciones limit 1), 1000);
  raise exception 'FALLÓ: un usuario pudo insertar un pago';
exception when insufficient_privilege then
  raise notice 'ok  un usuario del bufete no puede registrar pagos';
end $$;
reset role;

-- El check de medio y de monto funciona
do $$ begin
  insert into public.pagos (organizacion_id, monto, medio) values ((select id from public.organizaciones limit 1), 1000, 'bitcoin');
  raise exception 'FALLÓ: aceptó un medio inválido';
exception when check_violation then
  raise notice 'ok  rechaza medios de pago inválidos';
end $$;

-- Al borrar el bufete se borran sus pagos
delete from public.organizaciones where id = (select organizacion_id from public.pagos limit 1);
select pg_temp.esperar((select count(*) from public.pagos) = 0, 'al borrar el bufete se borran sus pagos');
\echo PAGOS OK
