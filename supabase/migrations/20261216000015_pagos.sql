-- Pagos de las suscripciones (inspirado en el panel de cobros de "Insolvencia OS", reconstruido para Walaw).
-- Es información del dueño de la plataforma (Oscar), NO del bufete: ningún usuario normal la ve ni la escribe.
-- El panel del dueño la lee y escribe con la llave de servicio (createAdminClient), que no pasa por RLS.

create table public.pagos (
  id               uuid primary key default gen_random_uuid(),
  organizacion_id  uuid not null references public.organizaciones (id) on delete cascade,
  monto            numeric(12,2) not null check (monto >= 0),
  medio            text not null default 'transferencia'
                     check (medio in ('transferencia', 'nequi', 'daviplata', 'wompi', 'pse', 'efectivo', 'otro')),
  meses            integer not null default 1 check (meses between 1 and 24),
  referencia       text check (length(referencia) <= 120),
  nota             text check (length(nota) <= 500),
  plan             text check (plan is null or plan in ('basico', 'profesional', 'firma')),
  vence_hasta      date,
  creado_en        timestamptz not null default now()
);
create index pagos_organizacion_idx on public.pagos (organizacion_id, creado_en desc);

-- RLS activo y sin políticas: nadie (ni anon ni authenticated) lo ve. Solo la llave de servicio del panel del dueño.
alter table public.pagos enable row level security;
revoke all on public.pagos from anon, authenticated;
grant select, insert, update, delete on public.pagos to service_role;
