import "server-only";

/**
 * Dueños de Walaw: las personas que administran la plataforma (activan bufetes, ven solicitudes de demo).
 * Se configuran en Vercel con la variable CORREOS_DUENOS (correos separados por coma).
 * Sin esa variable, nadie ve el panel.
 */
export function esDueno(email: string | null | undefined) {
  if (!email) return false;
  const duenos = (process.env.CORREOS_DUENOS ?? "")
    .split(",")
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);
  return duenos.includes(email.trim().toLowerCase());
}

/** Suma meses a una fecha AAAA-MM-DD (si el día no existe en el mes destino, usa el último día del mes). */
export function sumarMeses(fecha: string, meses: number) {
  const [a, m, d] = fecha.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(a, m - 1 + meses + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + meses, Math.min(d, ultimoDia))).toISOString().slice(0, 10);
}
