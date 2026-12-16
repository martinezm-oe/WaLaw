-- Agenda (migración 20261216000014). Usa a Ana (admin) y Carla (abogada) del Bufete A y a Beto (Bufete B), de 10_rls.sql.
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
insert into public.eventos (titulo, inicio, proceso_id, responsable_id)
values ('Audiencia inicial', now() + interval '2 days',
        (select id from public.procesos where organizacion_id = public.mi_organizacion() limit 1),
        '00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar((select count(*) from public.eventos) = 1, 'una abogada agenda una audiencia de su bufete');
do $$ begin
  insert into public.eventos (titulo, inicio, tipo) values ('Malo', now(), 'fiesta');
  raise exception 'FALLÓ: aceptó un tipo inválido';
exception when check_violation then
  raise notice 'ok  rechaza tipos inválidos';
end $$;
reset role;

select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar((select count(*) from public.eventos) = 0, 'otro bufete no ve la agenda');
delete from public.eventos;
reset role;
select pg_temp.esperar((select count(*) from public.eventos) = 1, 'otro bufete no borra la agenda');

select pg_temp.como('00000000-0000-0000-0000-00000000000b');
do $$ declare v_p uuid; begin
  select id into v_p from public.procesos where organizacion_id <> public.mi_organizacion() limit 1;
  reset role;
  select id into v_p from public.procesos where organizacion_id = (select organizacion_id from public.usuarios where id = '00000000-0000-0000-0000-00000000000a') limit 1;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
  execute 'set role authenticated';
  insert into public.eventos (titulo, inicio, proceso_id) values ('Ajeno', now(), v_p);
  raise exception 'FALLÓ: ligó un proceso de otro bufete';
exception when raise_exception then
  if sqlerrm like 'FALLÓ%' then raise; end if;
  raise notice 'ok  no se agenda sobre un proceso de otro bufete';
end $$;
do $$ begin
  insert into public.eventos (titulo, inicio, responsable_id) values ('Ajeno', now(), '00000000-0000-0000-0000-00000000000a');
  raise exception 'FALLÓ: asignó un responsable de otro bufete';
exception when raise_exception then
  if sqlerrm like 'FALLÓ%' then raise; end if;
  raise notice 'ok  no se asigna un responsable de otro bufete';
end $$;
do $$ begin
  insert into public.eventos (organizacion_id, titulo, inicio) values ((select organizacion_id from public.usuarios where id = '00000000-0000-0000-0000-00000000000a'), 'Colado', now());
  raise exception 'FALLÓ: creó un evento en otro bufete';
exception when insufficient_privilege then
  raise notice 'ok  no se crean eventos en otro bufete';
end $$;
reset role;

-- Al borrar el proceso se borran sus eventos
delete from public.procesos where id = (select proceso_id from public.eventos where titulo = 'Audiencia inicial');
select pg_temp.esperar((select count(*) from public.eventos where titulo = 'Audiencia inicial') = 0, 'al borrar el proceso se borran sus eventos');
\echo AGENDA OK
