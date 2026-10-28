-- Varias fuentes por proceso (migración 20261028000010): cada bufete activa fuentes solo en sus procesos.
-- Usa los bufetes A (Ana, Carla) y B (Beto) que crea 10_rls.sql.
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

do $$ begin
  perform set_config('prueba.proc_a', (select id::text from public.procesos where radicado = '05001310300820190045000'), false);
  perform set_config('prueba.proc_b', (select id::text from public.procesos where radicado = '11001310300120200012300'), false);
end $$;

-- Carla (abogada del Bufete A) activa Publicaciones procesales en un proceso de su bufete
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
insert into public.proceso_fuentes (proceso_id, fuente) values (current_setting('prueba.proc_a')::uuid, 'publicaciones');
select pg_temp.esperar((select count(*) from public.proceso_fuentes) = 1, 'una abogada activa una fuente en un proceso de su bufete');
select pg_temp.esperar(
  (select f.organizacion_id = p.organizacion_id from public.proceso_fuentes f join public.procesos p on p.id = f.proceso_id),
  'la fuente queda en el bufete del proceso');
update public.proceso_fuentes set activa = false;
select pg_temp.esperar((select not activa from public.proceso_fuentes), 'y la puede desactivar');

-- No puede escribir el estado de la consulta (lo escribe el robot)
do $$ begin
  update public.proceso_fuentes set estado_consulta = 'ok';
  raise exception 'FALLÓ: un usuario cambió el estado de la consulta';
exception when insufficient_privilege then
  raise notice 'ok  el estado de la consulta solo lo escribe el robot';
end $$;

-- Ni colgarle una fuente a un proceso de otro bufete
do $$ begin
  insert into public.proceso_fuentes (proceso_id, fuente) values (current_setting('prueba.proc_b')::uuid, 'publicaciones');
  raise exception 'FALLÓ: Carla activó una fuente en un proceso del Bufete B';
exception when insufficient_privilege then
  raise notice 'ok  no se puede activar una fuente en un proceso de otro bufete';
end $$;

-- Solo fuentes conocidas
do $$ begin
  insert into public.proceso_fuentes (proceso_id, fuente) values (current_setting('prueba.proc_a')::uuid, 'inventada');
  raise exception 'FALLÓ: aceptó una fuente desconocida';
exception when check_violation then
  raise notice 'ok  solo acepta fuentes conocidas';
end $$;
reset role;

-- Beto (Bufete B) no ve las fuentes del Bufete A
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar((select count(*) from public.proceso_fuentes) = 0, 'otro bufete no ve las fuentes ajenas');
update public.proceso_fuentes set activa = true;
reset role;
select pg_temp.esperar((select not activa from public.proceso_fuentes), 'otro bufete no puede cambiarlas');

-- Actuación de una fuente complementaria con enlace al documento público
insert into public.actuaciones (proceso_id, actuacion, hash, origen, enlace)
values (current_setting('prueba.proc_a')::uuid, 'Auto admite demanda', 'pub:prueba', 'publicaciones', 'https://publicacionesprocesales.ramajudicial.gov.co/c/document_library/get_file?uuid=x');
do $$ begin
  insert into public.actuaciones (proceso_id, actuacion, hash, enlace)
  values (current_setting('prueba.proc_a')::uuid, 'x', 'pub:malo', 'javascript:alert(1)');
  raise exception 'FALLÓ: aceptó un enlace que no es https';
exception when check_violation then
  raise notice 'ok  los enlaces de documentos deben ser https';
end $$;
delete from public.actuaciones where hash = 'pub:prueba';

-- Al eliminar el proceso se van sus fuentes
select pg_temp.esperar((select count(*) from public.proceso_fuentes where proceso_id = current_setting('prueba.proc_a')::uuid) = 1, 'antes de eliminar');
delete from public.proceso_fuentes;
select 'FUENTES POR PROCESO OK';

-- Cola del robot (llave de servicio): toma cada fuente activa una sola vez por revisión
insert into public.proceso_fuentes (proceso_id, fuente) values (current_setting('prueba.proc_a')::uuid, 'publicaciones');
select pg_temp.esperar(public.robot_fuentes_pendientes(now() - interval '1 hour') = 1, 'el robot sabe que hay una fuente pendiente');
select pg_temp.esperar((select count(*) from public.robot_tomar_fuentes(10, now() - interval '1 hour')) = 1, 'el robot toma la fuente activa');
select pg_temp.esperar(public.robot_fuentes_pendientes(now() - interval '1 hour') = 0, 'y ya no queda pendiente');
select pg_temp.esperar((select count(*) from public.robot_tomar_fuentes(10, now() - interval '1 hour')) = 0, 'y no la vuelve a tomar en la misma revisión');
update public.proceso_fuentes set ultimo_intento = now() - interval '1 day';
update public.procesos set archivado = true where id = current_setting('prueba.proc_a')::uuid;
select pg_temp.esperar((select count(*) from public.robot_tomar_fuentes(10, now() - interval '1 hour')) = 0, 'no toma fuentes de procesos archivados');
update public.procesos set archivado = false where id = current_setting('prueba.proc_a')::uuid;
update public.proceso_fuentes set activa = false;
select pg_temp.esperar((select count(*) from public.robot_tomar_fuentes(10, now() - interval '1 hour')) = 0, 'no toma fuentes desactivadas');
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
do $$ begin
  perform public.robot_tomar_fuentes(10, now());
  raise exception 'FALLÓ: un usuario usó la cola del robot';
exception when insufficient_privilege then
  raise notice 'ok  solo el robot usa su cola';
end $$;
reset role;
delete from public.proceso_fuentes;
select 'COLA DE FUENTES OK';
