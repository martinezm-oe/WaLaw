/**
 * Resumen de la semana (últimos 7 días): lo usan el correo de los lunes y la página "Tu semana".
 * Función pura: recibe los datos ya leídos de la base y arma lo que se muestra.
 */
import { MINUTOS_POR_CONSULTA } from "@/lib/monitor-consultas";

export type ProcesoSemana = {
  id: string;
  alias: string | null;
  radicado: string;
  despacho: string | null;
  responsable_id: string | null;
  estado_consulta: string;
  fecha_ultima_actuacion: string | null;
};
export type UsuarioSemana = { id: string; nombre: string };
export type ConMovimiento<P> = { proceso: P; nuevas: number };

export type ResumenSemana<P extends ProcesoSemana = ProcesoSemana> = {
  vigilados: number;
  totalNuevas: number;
  conMovimiento: ConMovimiento<P>[];
  mios: ConMovimiento<P>[];
  misNuevas: number;
  quietos: P[];
  noConsultados: P[];
  sinResponsable: P[];
  porAbogado: { usuario: UsuarioSemana; procesos: number }[];
  consultas: number;
  consultasOk: number;
  minutosGanados: number;
};

/**
 * @param nuevasPorProceso actuaciones nuevas detectadas en los últimos 7 días, por proceso
 * @param hace30 fecha AAAA-MM-DD: los procesos cuya última actuación es anterior están "quietos"
 */
export function resumirSemana<P extends ProcesoSemana>(datos: {
  procesos: P[];
  nuevasPorProceso: Map<string, number>;
  usuarios: UsuarioSemana[];
  yo: string;
  hace30: string;
  consultas?: number;
  consultasOk?: number;
}): ResumenSemana<P> {
  const { procesos, nuevasPorProceso, usuarios, yo, hace30 } = datos;
  const conMovimiento = procesos
    .filter((p) => nuevasPorProceso.has(p.id))
    .map((proceso) => ({ proceso, nuevas: nuevasPorProceso.get(proceso.id) ?? 0 }))
    .sort((a, b) => b.nuevas - a.nuevas);
  const mios = conMovimiento.filter((m) => m.proceso.responsable_id === yo);
  const consultasOk = datos.consultasOk ?? 0;
  return {
    vigilados: procesos.length,
    totalNuevas: conMovimiento.reduce((s, m) => s + m.nuevas, 0),
    conMovimiento,
    mios,
    misNuevas: mios.reduce((s, m) => s + m.nuevas, 0),
    quietos: procesos
      .filter((p) => p.fecha_ultima_actuacion && p.fecha_ultima_actuacion < hace30)
      .sort((a, b) => (a.fecha_ultima_actuacion ?? "").localeCompare(b.fecha_ultima_actuacion ?? "")),
    noConsultados: procesos.filter((p) => p.estado_consulta === "error"),
    sinResponsable: procesos.filter((p) => !p.responsable_id),
    porAbogado: usuarios
      .map((usuario) => ({ usuario, procesos: conMovimiento.filter((m) => m.proceso.responsable_id === usuario.id).length }))
      .filter((x) => x.procesos > 0)
      .sort((a, b) => b.procesos - a.procesos),
    consultas: datos.consultas ?? 0,
    consultasOk,
    minutosGanados: consultasOk * MINUTOS_POR_CONSULTA,
  };
}
