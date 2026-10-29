import type { Fuente } from "@/lib/db/tipos";

/** Datos generales de un proceso tal como los entrega la fuente (ya limpios). */
export type DatosProceso = {
  idProcesoFuente: number | null;
  despacho: string | null;
  departamento: string | null;
  ponente: string | null;
  tipo: string | null;
  clase: string | null;
  subclase: string | null;
  partes: string | null;
  esPrivado: boolean;
  fechaUltimaActuacion: string | null; // AAAA-MM-DD
};

export type ActuacionFuente = {
  fecha: string | null;
  actuacion: string;
  anotacion: string | null;
  fechaInicioTermino: string | null;
  fechaFinTermino: string | null;
  fechaRegistro: string | null;
  conDocumentos: boolean;
  idFuente: number | null;
  /** Huella estable para detectar duplicados (ver hash.ts) */
  hash: string;
};

export type OpcionesConsulta = {
  /**
   * Fecha de la última actuación que ya conocemos. Si la fuente dice lo mismo,
   * no se vuelve a pedir el detalle del proceso (ahorra una llamada).
   */
  fechaUltimaConocida?: string | null;
  /** Primera vez: traer todas las páginas. Robot diario: solo la primera (las más nuevas). */
  completa?: boolean;
  /**
   * Hora máxima (epoch ms) para terminar la consulta. Vercel corta cada función a los 60 s: si la Rama
   * está lenta, es mejor devolver "no consultado" a tiempo que dejar la pantalla o el robot colgados.
   */
  limite?: number;
};

export type ResultadoConsulta =
  | {
      estado: "ok";
      datos: DatosProceso;
      actuaciones: ActuacionFuente[];
      /** Carga completa que no trajo todo el historial (proceso con más actuaciones que el máximo) */
      historialIncompleto?: boolean;
      llamadas: number;
      duracionMs: number;
    }
  | { estado: "no_encontrado"; llamadas: number; duracionMs: number }
  | { estado: "error"; error: string; llamadas: number; duracionMs: number };

/** Interfaz común: cada fuente judicial (CPNU, SAMAI…) la implementa. */
export interface Conector {
  fuente: Fuente;
  consultarProceso(radicado: string, opciones?: OpcionesConsulta): Promise<ResultadoConsulta>;
}
