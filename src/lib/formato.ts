/** Formatos de fecha y texto en español de Colombia, hora de Bogotá. */

const ZONA = "America/Bogota";

/** "22 jul 2026" — para fechas sin hora (AAAA-MM-DD) */
export function fechaCorta(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = iso.length === 10 ? new Date(iso + "T12:00:00Z") : new Date(iso);
  return d.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: ZONA });
}

/** "26 oct, 3:06 p. m." */
export function fechaHora(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-CO", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: ZONA,
  });
}

/** "26 oct 2026, 3:06 p. m." — para documentos que se guardan (informe, PDF) */
export function fechaHoraConAnio(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: ZONA,
  });
}

/** "hace 3 días", "hoy", "ayer" — para fechas sin hora */
export function haceCuanto(iso: string | null | undefined, ahora = new Date()) {
  if (!iso) return "—";
  const hoy = new Date(ahora.toLocaleDateString("en-CA", { timeZone: ZONA }) + "T12:00:00Z");
  const d = new Date((iso.length === 10 ? iso : new Date(iso).toLocaleDateString("en-CA", { timeZone: ZONA })) + "T12:00:00Z");
  const dias = Math.round((hoy.getTime() - d.getTime()) / 86_400_000);
  if (dias <= 0) return "hoy";
  if (dias === 1) return "ayer";
  if (dias < 30) return `hace ${dias} días`;
  if (dias < 365) return `hace ${Math.round(dias / 30)} ${Math.round(dias / 30) === 1 ? "mes" : "meses"}`;
  return `hace ${Math.round(dias / 365)} ${Math.round(dias / 365) === 1 ? "año" : "años"}`;
}

/** 05001310300820190045000 → 05001-31-03-008-2019-00450-00 (como lo escriben los abogados) */
export function radicadoLegible(r: string) {
  if (!/^\d{23}$/.test(r)) return r;
  return `${r.slice(0, 5)}-${r.slice(5, 7)}-${r.slice(7, 9)}-${r.slice(9, 12)}-${r.slice(12, 16)}-${r.slice(16, 21)}-${r.slice(21)}`;
}

/** "JUZGADO 008 CIVIL DEL CIRCUITO DE MEDELLÍN" → "Juzgado 008 Civil del Circuito de Medellín" */
export function titulo(s: string | null | undefined) {
  if (!s) return "";
  const menores = new Set(["de", "del", "la", "las", "los", "y", "e", "en", "a", "con", "por", "para"]);
  return s
    .toLowerCase()
    .split(" ")
    .map((p, i) => (i > 0 && menores.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}

/** "Demandante/accionante: A | Demandado/indiciado/causante: B" → [{rol: "Demandante", nombre: "A"}, …] */
export function separarPartes(texto: string | null | undefined) {
  if (!texto) return [];
  return texto
    .split("|")
    .map((parte) => {
      const i = parte.indexOf(":");
      if (i < 0) return { rol: "Parte", nombre: parte.trim() };
      return { rol: parte.slice(0, i).split("/")[0].trim(), nombre: parte.slice(i + 1).trim() };
    })
    .filter((p) => p.nombre);
}

/** "A contra B" (y "y N más" si hay más partes): para reconocer el proceso en listas sin abrirlo. */
export function resumenPartes(texto: string | null | undefined) {
  const partes = separarPartes(texto);
  if (partes.length === 0) return "";
  const base = partes
    .slice(0, 2)
    .map((p) => p.nombre)
    .join(" contra ");
  return partes.length > 2 ? `${base} y ${partes.length - 2} más` : base;
}
