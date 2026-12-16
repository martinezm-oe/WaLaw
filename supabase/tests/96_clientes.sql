-- Clientes (migración 20261216000013). Usa a Ana (admin) y Carla (abogada) del Bufete A y a Beto (Bufete B), de 10_rls.sql.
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

select pg_temp.como('00000000-0000-0000-0000-00000000000c');
insert into public.clientes (nombre, documento, telefono, email) values ('Cliente de A', '1020304050', '300 123 4567', 'cliente@a.co');
select pg_temp.esperar((select count(*) from public.clientes) = 1, 'una abogada crea clientes en su bufete');
update public.procesos set cliente_id = (select id from public.clientes limit 1) where organizacion_id = public.mi_organizacion();
select pg_temp.esperar((select count(*) from public.procesos where cliente_id is not null) >= 1, 'y los liga a sus procesos');
delete from public.clientes;
select pg_temp.esperar((select count(*) from public.clientes) = 1, 'una abogada no elimina clientes');
do $$ begin
  insert into public.clientes (nombre, telefono) values ('Malo', 'no-es-telefono');
  raise exception 'FALLÓ: aceptó un teléfono inválido';
exception when check_violation then
  raise notice 'ok  rechaza teléfonos inválidos';
end $$;
reset role;

select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar((select count(*) from public.clientes) = 0, 'otro bufete no ve los clientes');
insert into public.clientes (nombre) values ('Cliente de B');
do $$ begin
  update public.procesos set cliente_id = (select id from public.clientes where nombre = 'Cliente de A');
  -- Beto no ve al cliente de A: el subselect da null y no liga nada; probamos con el id directo
  perform 1;
end $$;
reset role;
do $$ declare v_a uuid; begin
  select id into v_a from public.clientes where nombre = 'Cliente de A';
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
  execute 'set role authenticated';
  execute format('update public.procesos set cliente_id = %L', v_a);
  raise exception 'FALLÓ: ligó un proceso a un cliente de otro bufete';
exception when raise_exception then
  if sqlerrm like 'FALLÓ%' then raise; end if;
  raise notice 'ok  no se liga un proceso a un cliente de otro bufete';
end $$;
reset role;

select pg_temp.como('00000000-0000-0000-0000-00000000000a');
delete from public.clientes where nombre = 'Cliente de A';
select pg_temp.esperar((select count(*) from public.clientes) = 0, 'el admin elimina clientes');
select pg_temp.esperar((select count(*) from public.procesos where cliente_id is not null) = 0, 'sus procesos quedan sin cliente (no se borran)');
reset role;
\echo CLIENTES OK
