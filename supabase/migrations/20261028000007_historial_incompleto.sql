-- Procesos muy largos: en la carga inicial Walaw trae las 600 actuaciones más recientes.
-- Esta marca permite decirle al abogado que las más antiguas están solo en la Rama.
alter table public.procesos add column historial_incompleto boolean not null default false;
comment on column public.procesos.historial_incompleto is
  'true si la carga inicial no trajo todas las actuaciones (más de 600): las más antiguas están solo en la Rama.';
