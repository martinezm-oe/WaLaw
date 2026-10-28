-- =====================================================================
-- Segunda revisión del día (tarde, ~3:00 p. m. hora Colombia).
-- La bitácora del robot distingue la ronda de la madrugada ('manana') de la de la tarde ('tarde').
-- La tarde NO envía correos: lo que encuentre se ve en la app y sale en el correo de la mañana siguiente.
-- =====================================================================

alter table public.robot_ejecuciones
  add column turno text not null default 'manana'
  check (turno in ('manana', 'tarde'));

-- La revisión de la tarde también se cierra una sola vez por día
create unique index robot_un_cierre_tarde_por_dia
  on public.robot_ejecuciones (dia) where nota = 'tarde_cerrada';
