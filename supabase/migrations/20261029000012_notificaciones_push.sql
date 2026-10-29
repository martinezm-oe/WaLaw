-- Notificaciones en el celular (Web Push).
-- Cada persona puede activar las notificaciones en uno o varios aparatos (celular, computador).
-- Solo ve y borra las suyas; el robot las lee con la llave de servicio para enviar.

create table public.suscripciones_push (
  id               uuid primary key default gen_random_uuid(),
  organizacion_id  uuid not null references public.organizaciones (id) on delete cascade,
  usuario_id       uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  endpoint         text not null unique check (endpoint ~ '^https://'),
  p256dh           text not null check (length(p256dh) between 20 and 200),
  auth             text not null check (length(auth) between 10 and 100),
  aparato          text check (length(aparato) <= 200),
  creada_en        timestamptz not null default now()
);
create index suscripciones_push_usuario_idx on public.suscripciones_push (usuario_id);
alter table public.suscripciones_push alter column organizacion_id set default public.mi_organizacion();

alter table public.suscripciones_push enable row level security;
create policy "ver mis aparatos" on public.suscripciones_push
  for select to authenticated using (usuario_id = auth.uid());
create policy "registrar mis aparatos" on public.suscripciones_push
  for insert to authenticated
  with check (usuario_id = auth.uid() and organizacion_id = public.mi_organizacion());
create policy "quitar mis aparatos" on public.suscripciones_push
  for delete to authenticated using (usuario_id = auth.uid());

revoke all on public.suscripciones_push from anon;
revoke update on public.suscripciones_push from authenticated;
grant select, delete on public.suscripciones_push to authenticated;
grant insert (endpoint, p256dh, auth, aparato) on public.suscripciones_push to authenticated;
grant select, insert, update, delete on public.suscripciones_push to service_role;

-- Cada aviso se notifica al celular una sola vez (la revisión de la mañana y la de la tarde no repiten)
alter table public.notificaciones add column enviada_push boolean not null default false;
