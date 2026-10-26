import type { Fuente } from "@/lib/db/tipos";

import { crearConectorCpnu } from "./cpnu";
import { conectorSamai } from "./samai";
import type { Conector } from "./tipos";

export type { ActuacionFuente, Conector, DatosProceso, ResultadoConsulta } from "./tipos";

const conectores: Record<Fuente, Conector> = {
  cpnu: crearConectorCpnu(),
  samai: conectorSamai,
};

export function conectorPara(fuente: Fuente): Conector {
  return conectores[fuente];
}

/** Radicado colombiano: exactamente 23 dígitos (se ignoran espacios y guiones). */
export function normalizarRadicado(entrada: string): string | null {
  const solo = entrada.replace(/[\s.\-]/g, "");
  return /^\d{23}$/.test(solo) ? solo : null;
}
