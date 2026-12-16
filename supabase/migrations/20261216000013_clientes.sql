-- Clientes del bufete (inspirado en la ficha de "Insolvencia OS", reconstruido para Walaw).
-- Un cliente puede tener varios procesos; cada proceso tiene a lo sumo un cliente.
-- El bufete es el responsable de estos datos personales; Walaw los guarda como encargado (ver /privacidad).

create table public.clientes (
  id               uuid primary key default gen_random_uuid(),
  organizacion_id  uuid not null default public.mi_organizacion() references public.organizaciones (id) on delete cascade,
  nombre           text not null check (length(trim(nombre)) between 2 and 160),
  documento        text check (documento is null or documento ~ '^[0-9A-Za-z.\- ]{3,20}$'),
  telefono         text check (telefono is null or telefono ~ '^\+?[0-9 ()-]{7,20}$'),
  email            text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  notas            text check (length(notas) <= 4000),
  creado_en        timestamptz not null default now()
);
create index clientes_organizacion_idx on public.clientes (organizacion_id, nombre);

alter table public.clientes enable row level security;
create policy "ver clientes de mi bufete" on public.clientes
  for select to authenticated using (organizacion_id = public.mi_organizacion());
create policy "crear clientes en mi bufete" on public.clientes
  for insert to authenticated with check (organizacion_id = public.mi_organizacion());
create policy "editar clientes de mi bufete" on public.clientes
  for update to authenticated using (organizacion_id = public.mi_organizacion()) with check (organizacion_id = public.mi_organizacion());
create policy "admin elimina clientes" on public.clientes
  for delete to authenticated using (organizacion_id = public.mi_organizacion() and public.soy_admin());
revoke all on public.clientes from anon;
revoke insert, update on public.clientes from authenticated;
grant select, delete on public.clientes to authenticated;
grant insert (nombre, documento, telefono, email, notas) on public.clientes to authenticated;
grant update (nombre, documento, telefono, email, notas) on public.clientes to authenticated;
grant select, insert, update, delete on public.clientes to service_role;

-- Proceso → cliente (si se borra el cliente, el proceso queda sin cliente)
alter table public.procesos add column cliente_id uuid references public.clientes (id) on delete set null;
create index procesos_cliente_idx on public.procesos (cliente_id);
grant update (cliente_id) on public.procesos to authenticated;
grant insert (cliente_id) on public.procesos to authenticated;

-- El cliente de un proceso debe ser del mismo bufete
create or replace function public.validar_cliente()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.cliente_id is not null and not exists (
    select 1 from public.clientes where id = new.cliente_id and organizacion_id = new.organizacion_id
  ) then
    raise exception 'El cliente no pertenece a este bufete';
  end if;
  return new;
end;
$$;
create trigger procesos_cliente before insert or update of cliente_id, organizacion_id on public.procesos
  for each row execute function public.validar_cliente();
