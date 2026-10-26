/** Utilidades de tiempo en hora de Colombia (sin dependencias de servidor). */
export const ZONA = "America/Bogota";

/** Medianoche de hoy en Bogotá, como instante UTC. Colombia no tiene horario de verano (UTC-5). */
export function inicioDelDiaBogota(ahora = new Date()) {
  const dia = ahora.toLocaleDateString("en-CA", { timeZone: ZONA });
  return new Date(`${dia}T00:00:00-05:00`);
}
