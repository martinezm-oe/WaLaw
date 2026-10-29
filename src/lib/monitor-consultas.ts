/** Monitor de consultas: convierte los totales de la base (consultas_por_dia) en lo que muestra la página. */

/** Lo que tardaría una persona en consultar un proceso a mano en la página de la Rama (estimado). */
export const MINUTOS_POR_CONSULTA = 3;

export type FilaConsultas = {
  dia: string; // AAAA-MM-DD (Colombia)
  fuente: string;
  resultado: "ok" | "error" | "no_encontrado" | string;
  total: number;
  duracion_ms: number;
};

export type DiaConsultas = { dia: string; ok: number; noEncontrado: number; error: number };
export type FuenteConsultas = { fuente: string; consultas: number; ok: number; error: number; exito: number; promedioSeg: number };

export type Monitor = {
  dias: DiaConsultas[];
  totales: { consultas: number; ok: number; noEncontrado: number; error: number; exito: number; minutosAhorrados: number };
  porFuente: FuenteConsultas[];
};

export const NOMBRE_FUENTE: Record<string, string> = { cpnu: "Rama Judicial (CPNU)", samai: "SAMAI", publicaciones: "Publicaciones procesales" };

function restarDias(fecha: string, n: number) {
  return new Date(Date.parse(`${fecha}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
}

const porcentaje = (parte: number, total: number) => (total > 0 ? Math.round((parte / total) * 1000) / 10 : 0);

/**
 * @param hoy fecha de hoy en Colombia (AAAA-MM-DD)
 * @param dias cuántos días hacia atrás (incluye hoy), del más antiguo al más reciente
 */
export function armarMonitor(filas: FilaConsultas[], hoy: string, dias = 30): Monitor {
  const lista: DiaConsultas[] = Array.from({ length: dias }, (_, i) => ({ dia: restarDias(hoy, dias - 1 - i), ok: 0, noEncontrado: 0, error: 0 }));
  const porDia = new Map(lista.map((d) => [d.dia, d]));
  const fuentes = new Map<string, FuenteConsultas & { ms: number }>();

  for (const f of filas) {
    const d = porDia.get(f.dia);
    if (!d) continue; // fuera del periodo
    const n = Number(f.total) || 0;
    if (f.resultado === "ok") d.ok += n;
    else if (f.resultado === "no_encontrado") d.noEncontrado += n;
    else d.error += n;
    const fu = fuentes.get(f.fuente) ?? { fuente: f.fuente, consultas: 0, ok: 0, error: 0, exito: 0, promedioSeg: 0, ms: 0 };
    fu.consultas += n;
    if (f.resultado === "ok") fu.ok += n;
    if (f.resultado === "error") fu.error += n;
    fu.ms += Number(f.duracion_ms) || 0;
    fuentes.set(f.fuente, fu);
  }

  const ok = lista.reduce((s, d) => s + d.ok, 0);
  const noEncontrado = lista.reduce((s, d) => s + d.noEncontrado, 0);
  const error = lista.reduce((s, d) => s + d.error, 0);
  const consultas = ok + noEncontrado + error;
  // Exitosa = la fuente respondió. "No encontrado" también es una respuesta (el radicado no está en esa fuente);
  // solo cuentan como falla las consultas en que la fuente no contestó.
  return {
    dias: lista,
    totales: { consultas, ok, noEncontrado, error, exito: porcentaje(consultas - error, consultas), minutosAhorrados: ok * MINUTOS_POR_CONSULTA },
    porFuente: [...fuentes.values()]
      .map(({ ms, ...f }) => ({ ...f, exito: porcentaje(f.consultas - f.error, f.consultas), promedioSeg: f.consultas > 0 ? Math.round(ms / f.consultas / 100) / 10 : 0 }))
      .sort((a, b) => b.consultas - a.consultas),
  };
}

/** "12 h 30 min", "45 min", "0 min" */
export function tiempoLegible(minutos: number) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h.toLocaleString("es-CO")} h` : `${h.toLocaleString("es-CO")} h ${m} min`;
}
