-- Bienvenida guiada y "¿Te llamamos?" (P1 #9).
--  1. usuarios.bienvenida_vista_en: null = mostrar el recorrido de bienvenida la próxima vez que entre.
--  2. solicitudes_llamada: un abogado pide que Walaw lo llame. Solo la ve su bufete; el dueño de Walaw
--     las ve desde el Panel del dueño (con la llave de servicio, que no pasa por RLS).

alter table public.usuarios add column bienvenida_vista_en timestamptz;
-- Quien ya usaba Walaw no necesita el recorrido
update public.usuarios set bienvenida_vista_en = now();
-- Cada uno marca su propio recorrido como visto (la política "editar mi perfil o soy admin" ya limita las filas)
grant update (bienvenida_vista_en) on public.usuarios to authenticated;

create table public.solicitudes_llamada (
  id               uuid primary key default gen_random_uuid(),
  organizacion_id  uuid not null references public.organizaciones (id) on delete cascade,
  usuario_id       uuid references public.usuarios (id) on delete set null,
  nombre           text not null check (length(trim(nombre)) between 2 and 120),
  email            text not null check (length(email) <= 200),
  telefono         text not null check (telefono ~ '^\+?[0-9 ()-]{7,20}$'),
  horario          text not null default 'cualquiera' check (horario in ('manana', 'tarde', 'cualquiera')),
  motivo           text check (length(motivo) <= 1000),
  atendida_en      timestamptz,
  creada_en        timestamptz not null default now()
);
create index solicitudes_llamada_creada_idx on public.solicitudes_llamada (creada_en desc);
create index solicitudes_llamada_org_idx on public.solicitudes_llamada (organizacion_id);

alter table public.solicitudes_llamada enable row level security;

create policy "ver llamadas de mi bufete" on public.solicitudes_llamada
  for select to authenticated using (organizacion_id = public.mi_organizacion());
create policy "pedir llamada para mí" on public.solicitudes_llamada
  for insert to authenticated
  with check (organizacion_id = public.mi_organizacion() and usuario_id = auth.uid());
-- Nadie edita ni borra desde la app (el dueño marca "atendida" con la llave de servicio)
revoke update, delete on public.solicitudes_llamada from authenticated, anon;
revoke all on public.solicitudes_llamada from anon;
grant select, insert on public.solicitudes_llamada to authenticated;

-- Freno: máximo 3 solicitudes por persona al día
create or replace function public.limitar_solicitudes_llamada()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if (select count(*) from public.solicitudes_llamada
       where usuario_id = new.usuario_id and creada_en > now() - interval '1 day') >= 3 then
    raise exception 'Ya recibimos tus solicitudes de hoy. Te llamaremos pronto.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger solicitudes_llamada_limite before insert on public.solicitudes_llamada
  for each row execute function public.limitar_solicitudes_llamada();
