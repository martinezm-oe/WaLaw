/** Utilidades de tiempo en hora de Colombia (sin dependencias de servidor). */
export const ZONA = "America/Bogota";

/** Medianoche de hoy en Bogotá, como instante UTC. Colombia no tiene horario de verano (UTC-5). */
export function inicioDelDiaBogota(ahora = new Date()) {
  const dia = ahora.toLocaleDateString("en-CA", { timeZone: ZONA });
  return new Date(`${dia}T00:00:00-05:00`);
}

/** Las dos revisiones del día: la de la madrugada (con correo) y la de la tarde (solo avisos en la app). */
export type Turno = "manana" | "tarde";

/** Hora (Bogotá) desde la que una consulta cuenta como "de la tarde" y no se repite en la segunda revisión. */
export const HORA_CORTE_TARDE = 12;

/**
 * Corte de la revisión de la tarde: se vuelven a consultar los procesos cuya última consulta fue antes
 * de este instante. Normalmente es el mediodía de hoy (lo consultado por la mañana se revisa otra vez;
 * lo consultado a mano después del mediodía, no). Si la revisión arranca antes del mediodía
 * (solo pasa en pruebas o a mano), el corte es el momento en que arrancó, para no repetir en bucle.
 */
export function corteTarde(ahora = new Date()) {
  const mediodia = new Date(inicioDelDiaBogota(ahora).getTime() + HORA_CORTE_TARDE * 3600_000);
  return ahora < mediodia ? ahora : mediodia;
}
