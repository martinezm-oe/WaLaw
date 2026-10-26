\set ON_ERROR_STOP on
-- Corre después de 10_rls.sql (misma base): hay 2 procesos (Bufete A y Bufete B)
set role service_role;
do $$
declare n integer;
begin
  select count(*) into n from public.robot_tomar_procesos(10, now() - interval '1 hour');
  if n <> 2 then raise exception 'FALLÓ: esperaba 2 procesos para el robot, hubo %', n; end if;
  raise notice 'ok  el robot toma los procesos no consultados hoy';
  select count(*) into n from public.robot_tomar_procesos(10, now() - interval '1 hour');
  if n <> 0 then raise exception 'FALLÓ: tomó procesos ya reservados (%)', n; end if;
  raise notice 'ok  un proceso reservado no se toma dos veces';
end $$;
-- Bufete B con la prueba vencida: el robot no lo consulta
update public.procesos set robot_reservado_hasta = null;
update public.organizaciones set fecha_fin_prueba = now() - interval '1 day' where nombre = 'Bufete B';
do $$
declare n integer;
begin
  select count(*) into n from public.robot_tomar_procesos(10, now() - interval '1 hour');
  if n <> 1 then raise exception 'FALLÓ: con la prueba vencida esperaba 1, hubo %', n; end if;
  raise notice 'ok  no se consultan procesos de bufetes con la prueba vencida';
end $$;
-- Consultado hoy con éxito: no vuelve a salir; con error: sale a reintento después de 10 min
update public.procesos set robot_reservado_hasta = null, ultima_consulta = now(), estado_consulta = 'ok';
do $$
declare n integer;
begin
  select count(*) into n from public.robot_tomar_procesos(10, now() - interval '1 hour');
  if n <> 0 then raise exception 'FALLÓ: tomó un proceso ya consultado hoy'; end if;
  raise notice 'ok  un proceso consultado hoy no se repite';
end $$;
update public.procesos set estado_consulta = 'error', intentos_fallidos = 1, ultima_consulta = now() - interval '15 minutes';
do $$
declare n integer;
begin
  select count(*) into n from public.robot_tomar_procesos(10, now() - interval '1 hour');
  if n <> 1 then raise exception 'FALLÓ: el fallido no salió a reintento (%)', n; end if;
  raise notice 'ok  un proceso fallido se reintenta después de 10 minutos';
end $$;
reset role;
-- Un usuario normal no puede ejecutar el robot
set role authenticated;
do $$ begin
  perform public.robot_tomar_procesos(10, now());
  raise exception 'FALLÓ: un usuario ejecutó el robot';
exception when insufficient_privilege then
  raise notice 'ok  solo el servidor puede ejecutar el robot';
end $$;
reset role;
\echo PRUEBAS DEL ROBOT PASARON
