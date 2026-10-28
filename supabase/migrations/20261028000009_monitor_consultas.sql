-- =====================================================================
-- Monitor de consultas: totales por día (hora Colombia), fuente y resultado.
-- SECURITY INVOKER: corre con los permisos de quien la llama, así que la política RLS
-- "log de mi bufete" de consultas_log aplica tal cual (un bufete solo cuenta lo suyo).
-- =====================================================================

create index if not exists consultas_log_org_fecha_idx on public.consultas_log (organizacion_id, creada_en desc);

create or replace function public.consultas_por_dia(p_desde timestamptz)
returns table (dia date, fuente text, resultado text, total integer, duracion_ms bigint)
language sql stable security invoker set search_path = public
as $$
  select (c.creada_en at time zone 'America/Bogota')::date as dia,
         c.fuente,
         c.resultado,
         count(*)::integer as total,
         coalesce(sum(c.duracion_ms), 0)::bigint as duracion_ms
    from public.consultas_log c
   where c.creada_en >= p_desde
   group by 1, 2, 3
   order by 1
$$;

revoke all on function public.consultas_por_dia(timestamptz) from public, anon;
grant execute on function public.consultas_por_dia(timestamptz) to authenticated, service_role;
