-- Quien abre un enlace de invitación todavía no tiene cuenta (no puede leer la tabla).
-- Esta función devuelve SOLO lo necesario para mostrar "Te invitaron a <bufete>".
create or replace function public.ver_invitacion(p_token text)
returns table (email text, bufete text, rol text, vigente boolean)
language sql stable security definer set search_path = public
as $$
  select i.email, o.nombre, i.rol, (i.aceptada_en is null and i.expira_en > now())
    from public.invitaciones i
    join public.organizaciones o on o.id = i.organizacion_id
   where i.token = p_token
$$;

revoke all on function public.ver_invitacion(text) from public;
grant execute on function public.ver_invitacion(text) to anon, authenticated;
