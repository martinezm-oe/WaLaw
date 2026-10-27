-- Permisos finos sobre procesos (migración 20261027000004). Usa los bufetes de 10_rls.sql:
-- Ana (admin) y Carla (abogada) en el Bufete A.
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

-- Carla (abogada)
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
insert into public.procesos (radicado, alias) values ('76001310300220210012300', 'Registrado por Carla');
select pg_temp.esperar((select count(*) from public.procesos where alias = 'Registrado por Carla') = 1, 'una abogada registra procesos');
update public.procesos set alias = 'Renombrado por Carla', archivado = true where alias = 'Registrado por Carla';
select pg_temp.esperar((select archivado from public.procesos where alias = 'Renombrado por Carla'), 'una abogada cambia alias y archiva');
delete from public.procesos where alias = 'Renombrado por Carla';
select pg_temp.esperar((select count(*) from public.procesos where alias = 'Renombrado por Carla') = 1, 'una abogada NO puede eliminar procesos');
do $$ begin
  update public.procesos set estado_consulta = 'ok', despacho = 'inventado';
  raise exception 'FALLÓ: una abogada cambió datos del robot';
exception when insufficient_privilege then
  raise notice 'ok  nadie cambia desde la app los datos que trae la Rama';
end $$;
do $$ begin
  insert into public.procesos (radicado, estado_consulta) values ('76001310300220210012400', 'ok');
  raise exception 'FALLÓ: se registró un proceso ya marcado como consultado';
exception when insufficient_privilege then
  raise notice 'ok  un proceso nuevo siempre nace pendiente de consulta';
end $$;
reset role;

-- Ana (admin) sí elimina
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
delete from public.procesos where alias = 'Renombrado por Carla';
select pg_temp.esperar((select count(*) from public.procesos where alias = 'Renombrado por Carla') = 0, 'el admin elimina procesos');
reset role;

\echo PERMISOS DE PROCESOS OK
