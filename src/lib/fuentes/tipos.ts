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
   * no se descargan las actuaciones (ahorra llamadas y es más respetuoso con la fuente).
   */
  fechaUltimaConocida?: string | null;
  /** Primera vez: traer todas las páginas. Robot diario: solo la primera (las más nuevas). */
  completa?: boolean;
};

export type ResultadoConsulta =
  | {
      estado: "ok";
      datos: DatosProceso;
      /** null = no hubo cambios desde la última consulta (no se descargaron) */
      actuaciones: ActuacionFuente[] | null;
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
