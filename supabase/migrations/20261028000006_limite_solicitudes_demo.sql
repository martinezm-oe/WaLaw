-- Freno contra spam en las solicitudes de demo.
-- Cualquiera puede insertar en solicitudes_demo (también llamando a Supabase directamente con la llave
-- pública), así que el límite vive en la base de datos: máximo 3 por correo por hora y 30 por hora en total.

create or replace function public.limitar_solicitudes_demo()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if (select count(*) from public.solicitudes_demo
       where lower(email) = lower(new.email) and creada_en > now() - interval '1 hour') >= 3 then
    raise exception 'Demasiadas solicitudes con este correo. Intenta más tarde.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.solicitudes_demo where creada_en > now() - interval '1 hour') >= 30 then
    raise exception 'Demasiadas solicitudes en este momento. Intenta más tarde.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger solicitudes_demo_limite before insert on public.solicitudes_demo
  for each row execute function public.limitar_solicitudes_demo();

create index solicitudes_demo_creada_idx on public.solicitudes_demo (creada_en desc);
