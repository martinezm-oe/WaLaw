/** Agenda del bufete: fechas en hora de Colombia (UTC-5, sin horario de verano) y utilidades sin dependencias del servidor. */
import type { TipoEvento } from "@/lib/db/tipos";

export const TIPOS_EVENTO: { valor: TipoEvento; etiqueta: string }[] = [
  { valor: "audiencia", etiqueta: "Audiencia" },
  { valor: "cita", etiqueta: "Cita con cliente" },
  { valor: "vencimiento", etiqueta: "Vencimiento / término" },
  { valor: "otro", etiqueta: "Otro" },
];
export const etiquetaTipo = (t: string) => TIPOS_EVENTO.find((x) => x.valor === t)?.etiqueta ?? "Otro";

/** "2026-12-20" + "09:30" (hora de Colombia) → ISO en UTC. Sin hora → inicio del día. null si no es válida. */
export function inicioDesdeFormulario(fecha: string, hora: string | null) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
  const h = hora && /^\d{2}:\d{2}$/.test(hora) ? hora : "00:00";
  const t = Date.parse(`${fecha}T${h}:00-05:00`);
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  // Rechaza fechas que el navegador "corrige" (p. ej. 31 de febrero)
  return partesBogota(d.toISOString()).fecha === fecha ? d.toISOString() : null;
}

/** ISO → { fecha: "AAAA-MM-DD", hora: "HH:MM" } en hora de Colombia. */
export function partesBogota(iso: string) {
  const d = new Date(Date.parse(iso) - 5 * 3_600_000);
  return { fecha: d.toISOString().slice(0, 10), hora: d.toISOString().slice(11, 16) };
}

/** "9:30 a. m." */
export function horaLegible(iso: string) {
  const [h, m] = partesBogota(iso).hora.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."}`;
}

/** "Hoy", "Mañana" o "lunes 21 de diciembre" (con año si no es el actual). */
export function diaLegible(fecha: string, hoy: string) {
  const dias = Math.round((Date.parse(`${fecha}T12:00:00Z`) - Date.parse(`${hoy}T12:00:00Z`)) / 86_400_000);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Mañana";
  if (dias === -1) return "Ayer";
  const d = new Date(`${fecha}T12:00:00Z`);
  const texto = d.toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(fecha.slice(0, 4) !== hoy.slice(0, 4) ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Agrupa por día (hora de Colombia) conservando el orden. */
export function agruparPorDia<T extends { inicio: string }>(eventos: T[]) {
  const grupos: { fecha: string; eventos: T[] }[] = [];
  for (const e of eventos) {
    const { fecha } = partesBogota(e.inicio);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.fecha === fecha) ultimo.eventos.push(e);
    else grupos.push({ fecha, eventos: [e] });
  }
  return grupos;
}
