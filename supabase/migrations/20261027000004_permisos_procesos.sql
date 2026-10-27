-- Permisos finos sobre procesos.
-- Antes: cualquier miembro del bufete podía, llamando a Supabase directamente (sin pasar por la app),
--   · eliminar procesos (en la app solo el admin puede), y
--   · cambiar datos que escribe el robot (estado de consulta, despacho, fechas…).
-- Ahora la base de datos lo impide, igual que la app.

drop policy "procesos de mi bufete" on public.procesos;

create policy "ver procesos de mi bufete" on public.procesos
  for select to authenticated using (organizacion_id = public.mi_organizacion());
create policy "registrar procesos en mi bufete" on public.procesos
  for insert to authenticated with check (organizacion_id = public.mi_organizacion());
create policy "editar procesos de mi bufete" on public.procesos
  for update to authenticated
  using (organizacion_id = public.mi_organizacion())
  with check (organizacion_id = public.mi_organizacion());
create policy "admin elimina procesos de su bufete" on public.procesos
  for delete to authenticated using (organizacion_id = public.mi_organizacion() and public.soy_admin());

-- Desde la app solo se escriben estos campos; el resto lo escribe el robot con la llave de servicio
revoke insert, update on public.procesos from authenticated;
grant insert (organizacion_id, radicado, fuente, alias, responsable_id) on public.procesos to authenticated;
grant update (alias, responsable_id, archivado) on public.procesos to authenticated;
