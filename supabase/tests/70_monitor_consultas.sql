-- Monitor de consultas (migración 20261028000009): cada bufete cuenta solo sus consultas.
-- Usa los bufetes A y B que crea 10_rls.sql.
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

insert into public.consultas_log (organizacion_id, fuente, resultado, duracion_ms, creada_en)
select o.id, 'cpnu', r, 1000, now() - interval '1 hour'
  from public.organizaciones o, unnest(array['ok', 'ok', 'error']) r
 where o.nombre = 'Bufete A';
insert into public.consultas_log (organizacion_id, fuente, resultado, duracion_ms, creada_en)
select o.id, 'cpnu', 'ok', 500, now() - interval '40 days' from public.organizaciones o where o.nombre = 'Bufete A';
insert into public.consultas_log (organizacion_id, fuente, resultado, duracion_ms)
select o.id, 'cpnu', 'ok', 900 from public.organizaciones o where o.nombre = 'Bufete B';

select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar(
  (select sum(total) from public.consultas_por_dia(now() - interval '30 days')) = 3,
  'el monitor de Ana cuenta solo las consultas de su bufete en el periodo');
select pg_temp.esperar(
  (select total from public.consultas_por_dia(now() - interval '30 days') where resultado = 'error') = 1,
  'separa las consultas con error');
select pg_temp.esperar(
  (select sum(duracion_ms) from public.consultas_por_dia(now() - interval '30 days') where resultado = 'ok') = 2000,
  'suma la duración para el tiempo promedio');
reset role;

select pg_temp.como(null);
do $$ begin
  perform public.consultas_por_dia(now());
  raise exception 'FALLÓ: un visitante sin sesión pudo usar el monitor';
exception when insufficient_privilege then
  raise notice 'ok  un visitante sin sesión no puede usar el monitor';
end $$;
reset role;
select 'MONITOR DE CONSULTAS OK';
