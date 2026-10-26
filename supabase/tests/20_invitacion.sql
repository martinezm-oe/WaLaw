\set ON_ERROR_STOP on
-- Corre después de 10_rls.sql (misma base): usa la invitación pendiente de dani@bufete-a.co
set role anon;
do $$ begin
  if (select count(*) from public.invitaciones) <> 0 then
    raise exception 'FALLÓ: un visitante puede leer la tabla de invitaciones';
  end if;
  raise notice 'ok  un visitante no puede leer la tabla de invitaciones';
end $$;
reset role;
do $$ begin perform set_config('prueba.token', (select token from public.invitaciones where email = 'dani@bufete-a.co'), false); end $$;
set role anon;
do $$
declare r record;
begin
  select * into r from public.ver_invitacion(current_setting('prueba.token'));
  if r.email <> 'dani@bufete-a.co' or r.bufete <> 'Bufete A' or not r.vigente then
    raise exception 'FALLÓ: ver_invitacion devolvió %', r;
  end if;
  raise notice 'ok  con el token correcto se ve a qué bufete lo invitaron';
  select * into r from public.ver_invitacion('token-inventado');
  if r.email is not null then raise exception 'FALLÓ: token inventado devolvió datos'; end if;
  raise notice 'ok  un token inventado no devuelve nada';
end $$;
reset role;
\echo PRUEBAS DE INVITACIÓN PASARON
