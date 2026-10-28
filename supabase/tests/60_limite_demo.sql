-- Freno contra spam en solicitudes de demo (migración 20261028000006).
\set ON_ERROR_STOP on

create or replace function pg_temp.esperar(condicion boolean, mensaje text) returns void language plpgsql as $$
begin
  if not condicion then raise exception 'FALLÓ: %', mensaje; end if;
  raise notice 'ok  %', mensaje;
end $$;

delete from public.solicitudes_demo;
set role anon;
insert into public.solicitudes_demo (nombre, email) values ('Spam', 'spam@x.co'), ('Spam', 'spam@x.co'), ('Spam', 'SPAM@x.co');
do $$ begin
  insert into public.solicitudes_demo (nombre, email) values ('Spam', 'spam@x.co');
  raise exception 'FALLÓ: aceptó la cuarta solicitud del mismo correo en una hora';
exception when raise_exception then
  if sqlerrm like 'FALLÓ%' then raise; end if;
  raise notice 'ok  máximo 3 solicitudes por correo por hora';
end $$;
insert into public.solicitudes_demo (nombre, email) select 'Persona', 'p' || g || '@firma.co' from generate_series(1, 27) g;
do $$ begin
  insert into public.solicitudes_demo (nombre, email) values ('Una más', 'otra@firma.co');
  raise exception 'FALLÓ: aceptó más de 30 solicitudes en una hora';
exception when raise_exception then
  if sqlerrm like 'FALLÓ%' then raise; end if;
  raise notice 'ok  máximo 30 solicitudes por hora en total';
end $$;
reset role;
delete from public.solicitudes_demo;
\echo LÍMITE DE DEMOS OK
