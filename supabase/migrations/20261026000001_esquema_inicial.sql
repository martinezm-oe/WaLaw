-- =====================================================================
-- Walaw · Esquema inicial
-- Cada bufete (organización) solo puede ver y tocar sus propios datos:
-- todas las tablas con datos de clientes tienen organizacion_id + RLS.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------

-- Bufete / organización (el cliente que paga la suscripción)
create table public.organizaciones (
  id                  uuid primary key default gen_random_uuid(),
  nombre              text not null check (length(trim(nombre)) between 2 and 120),
  plan                text not null default 'prueba'
                        check (plan in ('prueba', 'basico', 'profesional', 'firma')),
  estado_suscripcion  text not null default 'prueba'
                        check (estado_suscripcion in ('prueba', 'activa', 'vencida', 'cancelada')),
  fecha_fin_prueba    timestamptz not null default (now() + interval '15 days'),
  creada_en           timestamptz not null default now()
);

-- Perfil de cada persona que usa Walaw (ligado a auth.users de Supabase)
create table public.usuarios (
  id                uuid primary key references auth.users (id) on delete cascade,
  organizacion_id   uuid not null references public.organizaciones (id) on delete cascade,
  nombre            text not null,
  email             text not null,
  rol               text not null default 'abogado' check (rol in ('admin', 'abogado')),
  recibir_correos   boolean not null default true,
  creado_en         timestamptz not null default now()
);
create index usuarios_organizacion_idx on public.usuarios (organizacion_id);

-- Invitaciones que el admin envía a los abogados de su bufete
create table public.invitaciones (
  id                uuid primary key default gen_random_uuid(),
  organizacion_id   uuid not null references public.organizaciones (id) on delete cascade,
  email             text not null,
  rol               text not null default 'abogado' check (rol in ('admin', 'abogado')),
  token             text not null unique default encode(gen_random_bytes(24), 'hex'),
  invitada_por      uuid references public.usuarios (id) on delete set null,
  aceptada_en       timestamptz,
  expira_en         timestamptz not null default (now() + interval '7 days'),
  creada_en         timestamptz not null default now()
);
create index invitaciones_organizacion_idx on public.invitaciones (organizacion_id);
create unique index invitaciones_pendiente_unica
  on public.invitaciones (organizacion_id, lower(email)) where aceptada_en is null;

-- Procesos judiciales vigilados
create table public.procesos (
  id                     uuid primary key default gen_random_uuid(),
  organizacion_id        uuid not null references public.organizaciones (id) on delete cascade,
  radicado               text not null check (radicado ~ '^[0-9]{23}$'),
  fuente                 text not null default 'cpnu' check (fuente in ('cpnu', 'samai')),
  alias                  text,
  responsable_id         uuid references public.usuarios (id) on delete set null,
  -- Datos que trae la fuente
  id_proceso_fuente      bigint,
  despacho               text,
  departamento           text,
  ponente                text,
  tipo                   text,
  clase                  text,
  subclase               text,
  partes                 text,
  es_privado             boolean not null default false,
  fecha_ultima_actuacion date,
  -- Estado de la vigilancia
  estado_consulta        text not null default 'pendiente'
                           check (estado_consulta in ('ok', 'error', 'pendiente', 'no_encontrado')),
  error_consulta         text,
  intentos_fallidos      integer not null default 0,
  ultima_consulta        timestamptz,
  ultimo_cambio          timestamptz,
  archivado              boolean not null default false,
  creado_en              timestamptz not null default now(),
  unique (organizacion_id, radicado, fuente)
);
create index procesos_organizacion_idx on public.procesos (organizacion_id);
create index procesos_responsable_idx on public.procesos (responsable_id);
create index procesos_robot_idx on public.procesos (archivado, ultima_consulta);

-- Actuaciones de cada proceso (lo que el juzgado registra)
create table public.actuaciones (
  id                    uuid primary key default gen_random_uuid(),
  organizacion_id       uuid not null references public.organizaciones (id) on delete cascade,
  proceso_id            uuid not null references public.procesos (id) on delete cascade,
  fecha                 date,
  actuacion             text not null,
  anotacion             text,
  fecha_inicio_termino  date,
  fecha_fin_termino     date,
  fecha_registro        date,
  con_documentos        boolean not null default false,
  id_fuente             bigint,
  -- Huella para no guardar dos veces la misma actuación
  hash                  text not null,
  -- true para las detectadas por el robot (no para la carga inicial)
  es_nueva              boolean not null default false,
  creada_en             timestamptz not null default now(),
  unique (proceso_id, hash)
);
create index actuaciones_proceso_fecha_idx on public.actuaciones (proceso_id, fecha desc);
create index actuaciones_organizacion_creada_idx on public.actuaciones (organizacion_id, creada_en desc);

-- Avisos para cada abogado (bandeja + correo)
create table public.notificaciones (
  id               uuid primary key default gen_random_uuid(),
  organizacion_id  uuid not null references public.organizaciones (id) on delete cascade,
  usuario_id       uuid not null references public.usuarios (id) on delete cascade,
  proceso_id       uuid not null references public.procesos (id) on delete cascade,
  actuacion_id     uuid references public.actuaciones (id) on delete cascade,
  leida            boolean not null default false,
  enviada_email    boolean not null default false,
  creada_en        timestamptz not null default now(),
  unique (usuario_id, actuacion_id)
);
create index notificaciones_usuario_idx on public.notificaciones (usuario_id, leida, creada_en desc);

-- Notas internas del bufete sobre un proceso
create table public.notas (
  id               uuid primary key default gen_random_uuid(),
  organizacion_id  uuid not null references public.organizaciones (id) on delete cascade,
  proceso_id       uuid not null references public.procesos (id) on delete cascade,
  autor_id         uuid references public.usuarios (id) on delete set null,
  texto            text not null check (length(trim(texto)) > 0),
  creada_en        timestamptz not null default now()
);
create index notas_proceso_idx on public.notas (proceso_id, creada_en desc);

-- Registro de cada consulta a una fuente (para soporte y estadísticas)
create table public.consultas_log (
  id               bigint generated always as identity primary key,
  organizacion_id  uuid not null references public.organizaciones (id) on delete cascade,
  proceso_id       uuid references public.procesos (id) on delete cascade,
  fuente           text not null,
  resultado        text not null check (resultado in ('ok', 'error', 'no_encontrado')),
  error            text,
  duracion_ms      integer,
  actuaciones_nuevas integer not null default 0,
  creada_en        timestamptz not null default now()
);
create index consultas_log_proceso_idx on public.consultas_log (proceso_id, creada_en desc);

-- Contactos que piden una demo desde la página pública
create table public.solicitudes_demo (
  id               uuid primary key default gen_random_uuid(),
  nombre           text not null check (length(trim(nombre)) between 2 and 120),
  email            text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  telefono         text,
  bufete           text,
  procesos_aprox   integer,
  mensaje          text check (length(mensaje) <= 2000),
  creada_en        timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Funciones de ayuda para las políticas (security definer evita recursión RLS)
-- ---------------------------------------------------------------------

create or replace function public.mi_organizacion()
returns uuid
language sql stable security definer set search_path = public
as $$
  select organizacion_id from public.usuarios where id = auth.uid()
$$;

create or replace function public.soy_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select rol = 'admin' from public.usuarios where id = auth.uid()), false)
$$;

-- ---------------------------------------------------------------------
-- Alta automática: al registrarse alguien en Supabase Auth
--  · si trae un token de invitación válido → entra al bufete que lo invitó
--  · si no → se crea su bufete (15 días de prueba) y queda como admin
-- ---------------------------------------------------------------------

create or replace function public.crear_perfil_nuevo_usuario()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_meta        jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_nombre      text  := coalesce(nullif(trim(v_meta->>'nombre'), ''), split_part(new.email, '@', 1));
  v_token       text  := nullif(v_meta->>'invitacion', '');
  v_invitacion  public.invitaciones%rowtype;
  v_org         uuid;
begin
  if v_token is not null then
    select * into v_invitacion
      from public.invitaciones
     where token = v_token
       and aceptada_en is null
       and expira_en > now()
       and lower(email) = lower(new.email)
     for update;
  end if;

  if v_invitacion.id is not null then
    insert into public.usuarios (id, organizacion_id, nombre, email, rol)
    values (new.id, v_invitacion.organizacion_id, v_nombre, new.email, v_invitacion.rol);
    update public.invitaciones set aceptada_en = now() where id = v_invitacion.id;
  else
    insert into public.organizaciones (nombre)
    values (coalesce(nullif(trim(v_meta->>'bufete'), ''), 'Bufete de ' || v_nombre))
    returning id into v_org;
    insert into public.usuarios (id, organizacion_id, nombre, email, rol)
    values (new.id, v_org, v_nombre, new.email, 'admin');
  end if;

  return new;
end;
$$;

create trigger al_crear_usuario_auth
  after insert on auth.users
  for each row execute function public.crear_perfil_nuevo_usuario();

-- La organización de una actuación/nota/notificación siempre es la de su proceso
create or replace function public.copiar_organizacion_del_proceso()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  select organizacion_id into new.organizacion_id from public.procesos where id = new.proceso_id;
  if new.organizacion_id is null then
    raise exception 'Proceso % no existe', new.proceso_id;
  end if;
  return new;
end;
$$;

create trigger actuaciones_org before insert or update of proceso_id on public.actuaciones
  for each row execute function public.copiar_organizacion_del_proceso();
create trigger notas_org before insert or update of proceso_id on public.notas
  for each row execute function public.copiar_organizacion_del_proceso();
create trigger notificaciones_org before insert or update of proceso_id on public.notificaciones
  for each row execute function public.copiar_organizacion_del_proceso();

-- El responsable de un proceso debe ser del mismo bufete
create or replace function public.validar_responsable()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.responsable_id is not null and not exists (
    select 1 from public.usuarios
     where id = new.responsable_id and organizacion_id = new.organizacion_id
  ) then
    raise exception 'El responsable no pertenece a este bufete';
  end if;
  return new;
end;
$$;

create trigger procesos_responsable before insert or update of responsable_id, organizacion_id on public.procesos
  for each row execute function public.validar_responsable();

-- ---------------------------------------------------------------------
-- Permisos explícitos (los proyectos nuevos de Supabase pueden no darlos solos).
-- Ojo: los permisos dicen QUÉ se puede hacer; RLS dice SOBRE CUÁLES FILAS.
-- ---------------------------------------------------------------------

grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant insert on public.solicitudes_demo to anon;

-- ---------------------------------------------------------------------
-- Seguridad por filas (RLS)
-- ---------------------------------------------------------------------

alter table public.organizaciones   enable row level security;
alter table public.usuarios         enable row level security;
alter table public.invitaciones     enable row level security;
alter table public.procesos         enable row level security;
alter table public.actuaciones      enable row level security;
alter table public.notificaciones   enable row level security;
alter table public.notas            enable row level security;
alter table public.consultas_log    enable row level security;
alter table public.solicitudes_demo enable row level security;

-- Organizaciones: cada uno ve la suya; solo el admin cambia el nombre.
-- (plan, estado y fechas los cambia Walaw con la llave de servicio)
create policy "ver mi organización" on public.organizaciones
  for select to authenticated using (id = public.mi_organizacion());
create policy "admin edita su organización" on public.organizaciones
  for update to authenticated
  using (id = public.mi_organizacion() and public.soy_admin())
  with check (id = public.mi_organizacion());
revoke update on public.organizaciones from authenticated;
grant update (nombre) on public.organizaciones to authenticated;

-- Usuarios: ven a los de su bufete; cada uno edita su perfil; el admin edita a todos los del bufete.
create policy "ver usuarios de mi bufete" on public.usuarios
  for select to authenticated using (organizacion_id = public.mi_organizacion());
create policy "editar mi perfil o soy admin" on public.usuarios
  for update to authenticated
  using (organizacion_id = public.mi_organizacion() and (id = auth.uid() or public.soy_admin()))
  with check (organizacion_id = public.mi_organizacion());
create policy "admin retira usuarios de su bufete" on public.usuarios
  for delete to authenticated
  using (organizacion_id = public.mi_organizacion() and public.soy_admin() and id <> auth.uid());
revoke update on public.usuarios from authenticated;
grant update (nombre, recibir_correos, rol) on public.usuarios to authenticated;

-- Un abogado no puede subirse a sí mismo a admin
create or replace function public.proteger_rol()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.rol is distinct from old.rol and auth.uid() is not null and not public.soy_admin() then
    raise exception 'Solo un administrador puede cambiar roles';
  end if;
  return new;
end;
$$;
create trigger usuarios_proteger_rol before update of rol on public.usuarios
  for each row execute function public.proteger_rol();

-- Invitaciones: solo el admin del bufete
create policy "admin gestiona invitaciones" on public.invitaciones
  for all to authenticated
  using (organizacion_id = public.mi_organizacion() and public.soy_admin())
  with check (organizacion_id = public.mi_organizacion() and public.soy_admin());

-- Procesos, actuaciones, notas: todo el bufete trabaja sobre los mismos procesos
create policy "procesos de mi bufete" on public.procesos
  for all to authenticated
  using (organizacion_id = public.mi_organizacion())
  with check (organizacion_id = public.mi_organizacion());

create policy "ver actuaciones de mi bufete" on public.actuaciones
  for select to authenticated using (organizacion_id = public.mi_organizacion());
-- (las actuaciones las escribe el servidor con la llave de servicio)

create policy "notas de mi bufete" on public.notas
  for select to authenticated using (organizacion_id = public.mi_organizacion());
create policy "crear notas en mi bufete" on public.notas
  for insert to authenticated
  with check (organizacion_id = public.mi_organizacion() and autor_id = auth.uid());
create policy "borrar mis notas" on public.notas
  for delete to authenticated
  using (organizacion_id = public.mi_organizacion() and (autor_id = auth.uid() or public.soy_admin()));

-- Notificaciones: cada abogado solo ve y marca las suyas
create policy "mis notificaciones" on public.notificaciones
  for select to authenticated using (usuario_id = auth.uid());
create policy "marcar mis notificaciones" on public.notificaciones
  for update to authenticated using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
revoke update on public.notificaciones from authenticated;
grant update (leida) on public.notificaciones to authenticated;

-- Log de consultas: lectura para el bufete
create policy "log de mi bufete" on public.consultas_log
  for select to authenticated using (organizacion_id = public.mi_organizacion());

-- Solicitudes de demo: cualquiera puede dejar sus datos, nadie las lee desde la app
create policy "cualquiera pide demo" on public.solicitudes_demo
  for insert to anon, authenticated with check (true);

-- Valores por defecto: la app no necesita enviar el bufete ni el autor
alter table public.procesos     alter column organizacion_id set default public.mi_organizacion();
alter table public.invitaciones alter column organizacion_id set default public.mi_organizacion();
alter table public.invitaciones alter column invitada_por    set default auth.uid();
alter table public.notas        alter column autor_id        set default auth.uid();
