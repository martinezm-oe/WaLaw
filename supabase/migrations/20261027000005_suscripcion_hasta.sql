-- Suscripción con fecha de vencimiento.
-- Oscar cobra por transferencia y activa cada bufete desde el panel del dueño por un periodo
-- (1, 3, 6 o 12 meses). Al pasar esa fecha el bufete deja de estar activo solo, sin que nadie
-- tenga que acordarse de suspenderlo. Sin fecha (null) = activo sin vencimiento.

alter table public.organizaciones add column suscripcion_hasta date;

comment on column public.organizaciones.suscripcion_hasta is
  'Último día (hora de Colombia) en que la suscripción pagada está vigente. Null = sin vencimiento.';

create or replace function public.organizacion_activa(p_org uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.organizaciones o
     where o.id = p_org
       and ((o.estado_suscripcion = 'activa'
             and (o.suscripcion_hasta is null
                  or o.suscripcion_hasta >= (now() at time zone 'America/Bogota')::date))
            or (o.estado_suscripcion = 'prueba' and o.fecha_fin_prueba > now()))
  )
$$;
