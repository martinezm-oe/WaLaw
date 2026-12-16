-- Agenda del bufete: audiencias, citas, vencimientos y otros compromisos (fase 2 de la integración con Insolvencia OS).
-- Los compromisos los escribe el bufete; los términos que publican los despachos siguen saliendo de las actuaciones.

create table public.eventos (
  id               uuid primary key default gen_random_uuid(),
  organizacion_id  uuid not null default public.mi_organizacion() references public.organizaciones (id) on delete cascade,
  tipo             text not null default 'audiencia' check (tipo in ('audiencia', 'cita', 'vencimiento', 'otro')),
  titulo           text not null check (length(trim(titulo)) between 2 and 160),
  inicio           timestamptz not null,
  todo_el_dia      boolean not null default false,
  duracion_min     integer not null default 60 check (duracion_min between 5 and 1440),
  lugar            text check (length(lugar) <= 300),
  notas            text check (length(notas) <= 2000),
  proceso_id       uuid references public.procesos (id) on delete cascade,
  cliente_id       uuid references public.clientes (id) on delete set null,
  responsable_id   uuid references public.usuarios (id) on delete set null,
  creado_por       uuid default auth.uid() references public.usuarios (id) on delete set null,
  creado_en        timestamptz not null default now()
);
create index eventos_organizacion_inicio_idx on public.eventos (organizacion_id, inicio);
create index eventos_proceso_idx on public.eventos (proceso_id);
create index eventos_cliente_idx on public.eventos (cliente_id);

alter table public.eventos enable row level security;
create policy "ver agenda de mi bufete" on public.eventos
  for select to authenticated using (organizacion_id = public.mi_organizacion());
create policy "crear en la agenda de mi bufete" on public.eventos
  for insert to authenticated with check (organizacion_id = public.mi_organizacion());
create policy "editar la agenda de mi bufete" on public.eventos
  for update to authenticated using (organizacion_id = public.mi_organizacion()) with check (organizacion_id = public.mi_organizacion());
create policy "borrar de la agenda de mi bufete" on public.eventos
  for delete to authenticated using (organizacion_id = public.mi_organizacion());
revoke all on public.eventos from anon;
revoke insert, update on public.eventos from authenticated;
grant select, delete on public.eventos to authenticated;
grant insert (tipo, titulo, inicio, todo_el_dia, duracion_min, lugar, notas, proceso_id, cliente_id, responsable_id) on public.eventos to authenticated;
grant update (tipo, titulo, inicio, todo_el_dia, duracion_min, lugar, notas, proceso_id, cliente_id, responsable_id) on public.eventos to authenticated;
grant select, insert, update, delete on public.eventos to service_role;

-- Proceso, cliente y responsable deben ser del mismo bufete
create or replace function public.validar_evento()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.proceso_id is not null and not exists (
    select 1 from public.procesos where id = new.proceso_id and organizacion_id = new.organizacion_id
  ) then
    raise exception 'El proceso no pertenece a este bufete';
  end if;
  if new.cliente_id is not null and not exists (
    select 1 from public.clientes where id = new.cliente_id and organizacion_id = new.organizacion_id
  ) then
    raise exception 'El cliente no pertenece a este bufete';
  end if;
  if new.responsable_id is not null and not exists (
    select 1 from public.usuarios where id = new.responsable_id and organizacion_id = new.organizacion_id
  ) then
    raise exception 'El responsable no pertenece a este bufete';
  end if;
  return new;
end;
$$;
create trigger eventos_validar before insert or update on public.eventos
  for each row execute function public.validar_evento();
