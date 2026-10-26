-- Pruebas de seguridad: dos bufetes que no deben verse entre sí.
-- Se corre con: npm run db:test  (Postgres local, ver scripts/probar-db.sh)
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

-- Registro: Ana crea el Bufete A, Beto crea el Bufete B (como lo hace Supabase Auth)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@bufete-a.co',  '{"nombre":"Ana","bufete":"Bufete A"}'),
  ('00000000-0000-0000-0000-00000000000b', 'beto@bufete-b.co', '{"nombre":"Beto","bufete":"Bufete B"}');

select pg_temp.esperar((select count(*) from public.organizaciones) = 2, 'cada registro crea su bufete');
select pg_temp.esperar((select rol from public.usuarios where email = 'ana@bufete-a.co') = 'admin', 'quien registra el bufete queda admin');
select pg_temp.esperar((select fecha_fin_prueba::date - creada_en::date from public.organizaciones where nombre = 'Bufete A') = 15, 'prueba de 15 días');

-- Ana invita a Carla (abogada)
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.invitaciones (email) values ('carla@bufete-a.co');
reset role;
insert into auth.users (id, email, raw_user_meta_data)
select '00000000-0000-0000-0000-00000000000c', 'carla@bufete-a.co',
       jsonb_build_object('nombre', 'Carla', 'invitacion', token)
  from public.invitaciones where email = 'carla@bufete-a.co';
select pg_temp.esperar(
  (select o.nombre from public.usuarios u join public.organizaciones o on o.id = u.organizacion_id where u.email = 'carla@bufete-a.co') = 'Bufete A',
  'la invitada entra al bufete que la invitó');
select pg_temp.esperar((select rol from public.usuarios where email = 'carla@bufete-a.co') = 'abogado', 'la invitada queda como abogada');
select pg_temp.esperar((select count(*) from public.organizaciones) = 2, 'aceptar invitación no crea otro bufete');

-- Un token robado no sirve con otro correo
insert into public.invitaciones (organizacion_id, email)
select id, 'dani@bufete-a.co' from public.organizaciones where nombre = 'Bufete A';
insert into auth.users (id, email, raw_user_meta_data)
select '00000000-0000-0000-0000-00000000000d', 'intruso@otro.co',
       jsonb_build_object('nombre', 'Intruso', 'invitacion', token)
  from public.invitaciones where email = 'dani@bufete-a.co';
select pg_temp.esperar(
  (select o.nombre from public.usuarios u join public.organizaciones o on o.id = u.organizacion_id where u.email = 'intruso@otro.co') <> 'Bufete A',
  'un token de invitación no sirve con otro correo');

-- Ana registra un proceso y Beto otro
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.procesos (radicado, alias, responsable_id)
values ('05001310300820190045000', 'Pertenencia Medellín', '00000000-0000-0000-0000-00000000000c');
reset role;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
insert into public.procesos (radicado, alias) values ('11001310300120200012300', 'Proceso de Beto');
reset role;

-- El servidor (llave de servicio) guarda actuaciones y notificaciones
set role service_role;
insert into public.actuaciones (proceso_id, fecha, actuacion, hash, organizacion_id)
select id, '2026-07-22', 'Fijacion Estado', 'h1', '00000000-0000-0000-0000-000000000000'
  from public.procesos where alias = 'Pertenencia Medellín';
insert into public.notificaciones (usuario_id, proceso_id, actuacion_id, organizacion_id)
select '00000000-0000-0000-0000-00000000000c', p.id, a.id, '00000000-0000-0000-0000-000000000000'
  from public.procesos p join public.actuaciones a on a.proceso_id = p.id where p.alias = 'Pertenencia Medellín';
reset role;
select pg_temp.esperar(
  (select a.organizacion_id = p.organizacion_id from public.actuaciones a join public.procesos p on p.id = a.proceso_id),
  'la actuación hereda el bufete del proceso aunque envíen otro');

-- Beto no ve nada del Bufete A
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
select pg_temp.esperar((select count(*) from public.procesos) = 1, 'Beto solo ve su proceso');
select pg_temp.esperar((select count(*) from public.actuaciones) = 0, 'Beto no ve actuaciones ajenas');
select pg_temp.esperar((select count(*) from public.usuarios) = 1, 'Beto solo ve a los de su bufete');
select pg_temp.esperar((select count(*) from public.organizaciones) = 1, 'Beto solo ve su bufete');
update public.procesos set alias = 'hackeado' where alias = 'Pertenencia Medellín';
reset role;
select pg_temp.esperar((select count(*) from public.procesos where alias = 'hackeado') = 0, 'Beto no puede editar procesos ajenos');

-- Beto no puede meter un proceso en el Bufete A (aunque sepa su id)
do $$ begin perform set_config('prueba.org_a', (select organizacion_id::text from public.usuarios where email = 'ana@bufete-a.co'), false); end $$;
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
do $$ begin
  insert into public.procesos (organizacion_id, radicado)
  values (current_setting('prueba.org_a')::uuid, '05001310300820190045001');
  raise exception 'FALLÓ: Beto insertó en el Bufete A';
exception when insufficient_privilege then
  raise notice 'ok  Beto no puede crear procesos en otro bufete';
end $$;
reset role;

-- Carla (abogada) ve los procesos de su bufete y solo sus notificaciones
select pg_temp.como('00000000-0000-0000-0000-00000000000c');
select pg_temp.esperar((select count(*) from public.procesos) = 1, 'Carla ve los procesos de su bufete');
select pg_temp.esperar((select count(*) from public.actuaciones) = 1, 'Carla ve las actuaciones de su bufete');
select pg_temp.esperar((select count(*) from public.notificaciones) = 1, 'Carla ve su notificación');
update public.notificaciones set leida = true;
select pg_temp.esperar((select bool_and(leida) from public.notificaciones), 'Carla marca su notificación como leída');
do $$ begin
  update public.usuarios set rol = 'admin' where id = auth.uid();
  raise exception 'FALLÓ: Carla se subió a admin';
exception when raise_exception then
  if sqlerrm like 'FALLÓ%' then raise; end if;
  raise notice 'ok  una abogada no puede volverse admin';
end $$;
do $$ begin
  insert into public.invitaciones (email) values ('x@y.co');
  raise exception 'FALLÓ: Carla creó una invitación';
exception when insufficient_privilege then
  raise notice 'ok  solo el admin invita';
end $$;
insert into public.notas (proceso_id, texto) select id, 'Llamar al cliente' from public.procesos;
select pg_temp.esperar((select autor_id from public.notas) = auth.uid(), 'la nota queda a nombre de quien la escribe');
reset role;

-- Ana (admin) no ve la notificación de Carla
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
select pg_temp.esperar((select count(*) from public.notificaciones) = 0, 'cada quien ve solo sus notificaciones');
do $$ begin
  update public.organizaciones set estado_suscripcion = 'activa';
  raise exception 'FALLÓ: el admin se activó la suscripción';
exception when insufficient_privilege then
  raise notice 'ok  nadie se activa la suscripción desde la app';
end $$;
reset role;

-- Responsable de otro bufete: no
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
do $$ begin
  update public.procesos set responsable_id = '00000000-0000-0000-0000-00000000000c';
  raise exception 'FALLÓ: responsable de otro bufete';
exception when raise_exception then
  if sqlerrm like 'FALLÓ%' then raise; end if;
  raise notice 'ok  el responsable debe ser del mismo bufete';
end $$;
reset role;

-- Visitante anónimo: solo puede pedir demo
select pg_temp.como(null);
insert into public.solicitudes_demo (nombre, email, bufete) values ('Laura', 'laura@firma.co', 'Firma L');
select pg_temp.esperar((select count(*) from public.procesos) = 0, 'un visitante no ve procesos');
select pg_temp.esperar((select count(*) from public.solicitudes_demo) = 0, 'un visitante no lee las solicitudes de demo');
reset role;

-- Radicado inválido
do $$ begin
  insert into public.procesos (organizacion_id, radicado)
  select id, '123' from public.organizaciones limit 1;
  raise exception 'FALLÓ: aceptó radicado corto';
exception when check_violation then
  raise notice 'ok  el radicado debe tener 23 dígitos';
end $$;

\echo TODAS LAS PRUEBAS DE BASE DE DATOS PASARON
