-- Bienvenida guiada y "¿Te llamamos?" (migración 20261028000011).
-- Usa los bufetes A (Ana admin, Carla abogada) y B (Beto) que crea 10_rls.sql.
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

-- Recorrido de bienvenida
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar(
  (select bienvenida_vista_en is null from public.usuarios where id = '00000000-0000-0000-0000-00000000000c'),
  'una persona nueva no ha visto la bienvenida');
update public.usuarios set bienvenida_vista_en = now() where id = '00000000-0000-0000-0000-00000000000c';
select pg_temp.esperar(
  (select bienvenida_vista_en is not null from public.usuarios where id = '00000000-0000-0000-0000-00000000000c'),
  'cada uno marca su bienvenida como vista');
-- Beto (otro bufete) no puede tocar la de Ana
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
update public.usuarios set bienvenida_vista_en = now() where id = '00000000-0000-0000-0000-00000000000a';
reset role;
select pg_temp.esperar(
  (select bienvenida_vista_en is null from public.usuarios where id = '00000000-0000-0000-0000-00000000000a'),
  'otro bufete no cambia la bienvenida de nadie');

-- "¿Te llamamos?"
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
insert into public.solicitudes_llamada (organizacion_id, usuario_id, nombre, email, telefono, horario, motivo)
values (public.mi_organizacion(), auth.uid(), 'Carla', 'carla@bufete-a.co', '+57 300 123 4567', 'manana', 'Cargar procesos');
select pg_temp.esperar((select count(*) from public.solicitudes_llamada) = 1, 'una abogada pide que la llamen');

do $$ begin
  insert into public.solicitudes_llamada (organizacion_id, usuario_id, nombre, email, telefono)
  values (public.mi_organizacion(), '00000000-0000-0000-0000-00000000000a', 'Ana', 'ana@bufete-a.co', '3001234567');
  raise exception 'FALLÓ: pidió una llamada a nombre de otra persona';
exception when insufficient_privilege or check_violation then
  raise notice 'ok  no puede pedir una llamada a nombre de otra persona';
end $$;

do $$ begin
  insert into public.solicitudes_llamada (organizacion_id, usuario_id, nombre, email, telefono)
  values (public.mi_organizacion(), auth.uid(), 'Carla', 'carla@bufete-a.co', 'no es un teléfono');
  raise exception 'FALLÓ: guardó un teléfono inválido';
exception when check_violation then
  raise notice 'ok  rechaza teléfonos inválidos';
end $$;

do $$ begin
  update public.solicitudes_llamada set atendida_en = now();
  raise exception 'FALLÓ: un usuario marcó su llamada como atendida';
exception when insufficient_privilege then
  raise notice 'ok  solo el dueño de Walaw marca una llamada como atendida';
end $$;

-- Freno: máximo 3 al día por persona
insert into public.solicitudes_llamada (organizacion_id, usuario_id, nombre, email, telefono)
values (public.mi_organizacion(), auth.uid(), 'Carla', 'carla@bufete-a.co', '3001234567'),
       (public.mi_organizacion(), auth.uid(), 'Carla', 'carla@bufete-a.co', '3001234567');
do $$ begin
  insert into public.solicitudes_llamada (organizacion_id, usuario_id, nombre, email, telefono)
  values (public.mi_organizacion(), auth.uid(), 'Carla', 'carla@bufete-a.co', '3001234567');
  raise exception 'FALLÓ: dejó pedir más de 3 llamadas en un día';
exception when raise_exception then
  raise notice 'ok  máximo 3 solicitudes de llamada al día por persona';
end $$;

-- Otro bufete no ve las solicitudes; el anónimo tampoco
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar((select count(*) from public.solicitudes_llamada) = 0, 'otro bufete no ve las solicitudes de llamada');
select pg_temp.como(null);
do $$ begin
  perform count(*) from public.solicitudes_llamada;
  raise exception 'FALLÓ: un anónimo leyó solicitudes de llamada';
exception when insufficient_privilege then
  raise notice 'ok  sin sesión no se ven las solicitudes de llamada';
end $$;

reset role;
delete from public.solicitudes_llamada;
select 'BIENVENIDA Y LLAMADAS OK';
