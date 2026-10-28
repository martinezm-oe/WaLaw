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
