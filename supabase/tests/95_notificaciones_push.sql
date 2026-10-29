-- Notificaciones en el celular (migración 20261029000012). Usa a Ana y Carla (Bufete A) y Beto (Bufete B) de 10_rls.sql.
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
insert into public.suscripciones_push (endpoint, p256dh, auth) values ('https://push.example/carla', repeat('p', 40), repeat('a', 16));
select pg_temp.esperar((select count(*) from public.suscripciones_push) = 1, 'cada persona registra su aparato');
reset role;

select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar((select count(*) from public.suscripciones_push) = 0, 'ni el admin del mismo bufete ve los aparatos de otra persona');
delete from public.suscripciones_push;
reset role;
select pg_temp.esperar((select count(*) from public.suscripciones_push) = 1, 'nadie borra los aparatos de otra persona');

select pg_temp.como('00000000-0000-0000-0000-00000000000b');
do $$ begin
  insert into public.suscripciones_push (usuario_id, endpoint, p256dh, auth)
  values ('00000000-0000-0000-0000-00000000000c', 'https://push.example/falso', repeat('p', 40), repeat('a', 16));
  raise exception 'FALLÓ: registró un aparato a nombre de otra persona';
exception when insufficient_privilege then
  raise notice 'ok  nadie registra aparatos a nombre de otra persona';
end $$;
reset role;

select pg_temp.como('00000000-0000-0000-0000-00000000000c');
delete from public.suscripciones_push;
select pg_temp.esperar((select count(*) from public.suscripciones_push) = 0, 'cada quien puede quitar su aparato');
reset role;
\echo NOTIFICACIONES EN EL CELULAR OK
