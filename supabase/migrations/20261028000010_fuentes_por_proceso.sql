-- =====================================================================
-- Varias fuentes por proceso (P1 #7).
-- La fuente PRINCIPAL sigue en procesos.fuente (CPNU o SAMAI). Aquí se guardan las fuentes
-- COMPLEMENTARIAS que el bufete activa por proceso; la primera es "publicaciones"
-- (Publicaciones Procesales de la Rama Judicial: estados, edictos, traslados).
-- =====================================================================

create table public.proceso_fuentes (
  id               uuid primary key default gen_random_uuid(),
  organizacion_id  uuid not null references public.organizaciones (id) on delete cascade,
  proceso_id       uuid not null references public.procesos (id) on delete cascade,
  fuente           text not null check (fuente in ('publicaciones')),
  activa           boolean not null default true,
  estado_consulta  text not null default 'pendiente' check (estado_consulta in ('ok', 'error', 'pendiente')),
  error_consulta   text,
  ultima_consulta  timestamptz,
  -- Último intento del robot (bien o mal): cada revisión intenta una sola vez por fila
  ultimo_intento   timestamptz,
  creada_en        timestamptz not null default now(),
  unique (proceso_id, fuente)
);
create index proceso_fuentes_org_idx on public.proceso_fuentes (organizacion_id, fuente) where activa;

-- La organización de la fila siempre es la del proceso (misma regla que actuaciones y notas)
create trigger proceso_fuentes_org before insert or update of proceso_id on public.proceso_fuentes
  for each row execute function public.copiar_organizacion_del_proceso();

alter table public.proceso_fuentes enable row level security;

-- Todo el bufete ve y activa/desactiva fuentes de sus procesos (como alias o responsable)
create policy "ver fuentes de mi bufete" on public.proceso_fuentes
  for select to authenticated using (organizacion_id = public.mi_organizacion());
create policy "activar fuentes en mi bufete" on public.proceso_fuentes
  for insert to authenticated with check (organizacion_id = public.mi_organizacion());
create policy "cambiar fuentes de mi bufete" on public.proceso_fuentes
  for update to authenticated
  using (organizacion_id = public.mi_organizacion())
  with check (organizacion_id = public.mi_organizacion());
-- (el estado de la consulta lo escribe el robot con la llave de servicio)
revoke insert, update, delete on public.proceso_fuentes from authenticated;
grant select on public.proceso_fuentes to authenticated;
grant insert (proceso_id, fuente, activa) on public.proceso_fuentes to authenticated;
grant update (activa) on public.proceso_fuentes to authenticated;
grant select, insert, update, delete on public.proceso_fuentes to service_role;

-- Actuaciones: de qué fuente complementaria vienen (null = la principal) y enlace al documento público
alter table public.actuaciones
  add column origen text check (origen in ('publicaciones')),
  add column enlace text check (enlace ~ '^https://');

-- ---------------------------------------------------------------------
-- Cola del robot: toma (y marca como intentadas) las fuentes complementarias activas que no se han
-- intentado desde p_corte. Se ordenan por radicado para que los procesos del mismo despacho queden
-- seguidos y compartan una sola búsqueda. Solo procesos vigilados de bufetes con suscripción activa.
-- ---------------------------------------------------------------------
create or replace function public.robot_tomar_fuentes(p_limite integer, p_corte timestamptz)
returns table (id uuid, fuente text, ultima_consulta timestamptz, proceso_id uuid, organizacion_id uuid, radicado text, responsable_id uuid)
language plpgsql security definer set search_path = public
as $$
begin
  return query
  with tomadas as (
    update public.proceso_fuentes f
       set ultimo_intento = now()
     where f.id in (
       select c.id
         from public.proceso_fuentes c
         join public.procesos p on p.id = c.proceso_id
        where c.activa
          and not p.archivado
          and public.organizacion_activa(p.organizacion_id)
          and (c.ultimo_intento is null or c.ultimo_intento < p_corte)
        order by p.radicado
        limit p_limite
        for update of c skip locked
     )
    returning f.id, f.fuente, f.ultima_consulta, f.proceso_id
  )
  select t.id, t.fuente, t.ultima_consulta, t.proceso_id, p.organizacion_id, p.radicado, p.responsable_id
    from tomadas t join public.procesos p on p.id = t.proceso_id
   order by p.radicado;
end;
$$;
revoke all on function public.robot_tomar_fuentes(integer, timestamptz) from public, anon, authenticated;
grant execute on function public.robot_tomar_fuentes(integer, timestamptz) to service_role;

-- ¿Quedan fuentes complementarias por intentar en esta revisión? (para no cerrar el día antes de tiempo)
create or replace function public.robot_fuentes_pendientes(p_corte timestamptz)
returns integer
language sql stable security definer set search_path = public
as $$
  select count(*)::integer
    from public.proceso_fuentes c
    join public.procesos p on p.id = c.proceso_id
   where c.activa
     and not p.archivado
     and public.organizacion_activa(p.organizacion_id)
     and (c.ultimo_intento is null or c.ultimo_intento < p_corte)
$$;
revoke all on function public.robot_fuentes_pendientes(timestamptz) from public, anon, authenticated;
grant execute on function public.robot_fuentes_pendientes(timestamptz) to service_role;
