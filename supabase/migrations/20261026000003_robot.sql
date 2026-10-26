-- =====================================================================
-- Robot diario: reserva de procesos (para no consultar dos veces el mismo)
-- y bitácora de cada ejecución.
-- =====================================================================

alter table public.procesos add column robot_reservado_hasta timestamptz;

create table public.robot_ejecuciones (
  id          bigint generated always as identity primary key,
  dia         date not null default (now() at time zone 'America/Bogota')::date,
  eslabon     integer not null default 0,
  inicio      timestamptz not null default now(),
  fin         timestamptz,
  procesados  integer not null default 0,
  nuevas      integer not null default 0,
  errores     integer not null default 0,
  nota        text
);
create index robot_ejecuciones_dia_idx on public.robot_ejecuciones (dia desc, id desc);
-- El cierre del día (envío de correos) solo puede ocurrir una vez por día
create unique index robot_un_cierre_por_dia on public.robot_ejecuciones (dia) where nota = 'dia_cerrado';
alter table public.robot_ejecuciones enable row level security;
-- Sin políticas: solo el servidor (llave de servicio) la lee y escribe.

-- ¿El bufete está activo? (en prueba vigente o con suscripción activa)
create or replace function public.organizacion_activa(p_org uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.organizaciones o
     where o.id = p_org
       and (o.estado_suscripcion = 'activa'
            or (o.estado_suscripcion = 'prueba' and o.fecha_fin_prueba > now()))
  )
$$;

-- Toma (y reserva por 3 minutos) los siguientes procesos que el robot debe consultar.
--  · primero los pendientes (nunca consultados), luego los más antiguos
--  · los que ya se consultaron hoy no vuelven a salir, salvo que hayan fallado
--    y quieran reintento (p_reintentar), con al menos 10 minutos entre intentos
create or replace function public.robot_tomar_procesos(
  p_limite      integer,
  p_inicio_dia  timestamptz,
  p_reintentar  boolean default true,
  p_max_intentos integer default 4,
  p_segundos_entre_intentos integer default 600
)
returns setof public.procesos
language plpgsql security definer set search_path = public
as $$
begin
  return query
  update public.procesos p
     set robot_reservado_hasta = now() + interval '3 minutes'
   where p.id in (
     select c.id
       from public.procesos c
      where not c.archivado
        and public.organizacion_activa(c.organizacion_id)
        and (c.robot_reservado_hasta is null or c.robot_reservado_hasta < now())
        and (
          c.ultima_consulta is null
          or c.ultima_consulta < p_inicio_dia
          or (p_reintentar
              and c.estado_consulta = 'error'
              and c.intentos_fallidos < p_max_intentos
              and c.ultima_consulta < now() - make_interval(secs => p_segundos_entre_intentos))
        )
      order by (c.estado_consulta = 'pendiente') desc, c.ultima_consulta nulls first
      limit p_limite
      for update skip locked
   )
  returning p.*;
end;
$$;

-- Cuántos fallidos esperan reintento (para saber si vale la pena seguir)
create or replace function public.robot_reintentos_en_espera(p_max_intentos integer default 4)
returns integer
language sql stable security definer set search_path = public
as $$
  select count(*)::integer
    from public.procesos c
   where not c.archivado
     and c.estado_consulta = 'error'
     and c.intentos_fallidos < p_max_intentos
     and public.organizacion_activa(c.organizacion_id)
$$;

revoke all on function public.robot_tomar_procesos(integer, timestamptz, boolean, integer, integer) from public, anon, authenticated;
revoke all on function public.robot_reintentos_en_espera(integer) from public, anon, authenticated;
grant execute on function public.robot_tomar_procesos(integer, timestamptz, boolean, integer, integer) to service_role;
grant execute on function public.robot_reintentos_en_espera(integer) to service_role;
grant all on public.robot_ejecuciones to service_role;
