/**
 * SPIKE — Consulta de Procesos Nacional Unificada (CPNU) de la Rama Judicial.
 *
 * Código de prueba para validar que podemos consultar la fuente. En `feature/conectores`
 * esto se convierte en el conector definitivo (src/lib/fuentes/cpnu.ts).
 *
 * Flujo: radicado → lista de procesos (puede haber varios: una entrada por instancia/despacho)
 *        → por cada uno: detalle + sujetos + actuaciones.
 *
 * Regla de oro: si la fuente falla, NO inventamos datos. Devolvemos el error tal cual.
 */

export const CPNU_BASE_URL = "https://consultaprocesos.ramajudicial.gov.co:448/api/v2";

const USER_AGENT = "WalawBot/0.1 (+vigilancia de procesos; contacto: soporte@walaw.co)";
const TIMEOUT_MS = 20_000;
const REINTENTOS = 2;
const PAUSA_ENTRE_LLAMADAS_MS = 300;
const MAX_PAGINAS_ACTUACIONES = 10;

export class CpnuError extends Error {
  constructor(
    message: string,
    public readonly url: string,
    public readonly status?: number,
    public readonly causa?: string
  ) {
    super(message);
    this.name = "CpnuError";
  }
}

export type LlamadaLog = {
  url: string;
  status: number | null;
  duracionMs: number;
  intento: number;
  error?: string;
};

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function describirCausa(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = (err as Error & { cause?: { code?: string; message?: string } }).cause;
  return [err.name, err.message, cause?.code, cause?.message].filter(Boolean).join(" | ");
}

async function getJson<T>(path: string, log: LlamadaLog[]): Promise<T> {
  const url = `${CPNU_BASE_URL}${path}`;
  let ultimoError: CpnuError | null = null;

  for (let intento = 1; intento <= REINTENTOS + 1; intento++) {
    const inicio = Date.now();
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
    } catch (err) {
      // Error de red: DNS, TLS, conexión cortada, tiempo agotado...
      const causa = describirCausa(err);
      log.push({ url, status: null, duracionMs: Date.now() - inicio, intento, error: causa });
      ultimoError = new CpnuError("No se pudo conectar con CPNU", url, undefined, causa);
      if (intento <= REINTENTOS) await esperar(1000 * 2 ** (intento - 1)); // 1 s, 2 s
      continue;
    }

    log.push({ url, status: res.status, duracionMs: Date.now() - inicio, intento });
    if (res.ok) return (await res.json()) as T;

    const cuerpo = (await res.text()).slice(0, 300);
    ultimoError = new CpnuError(`CPNU respondió HTTP ${res.status}`, url, res.status, cuerpo);
    // Un 4xx (salvo 429 "demasiadas peticiones") no se arregla reintentando.
    if (res.status < 500 && res.status !== 429) break;
    if (intento <= REINTENTOS) await esperar(1000 * 2 ** (intento - 1));
  }
  throw ultimoError!;
}

/* ---------- Tipos crudos (como los devuelve CPNU; se validan en el spike) ---------- */

type Paginacion = {
  cantidadRegistros?: number;
  registrosPagina?: number;
  cantidadPaginas?: number;
  pagina?: number;
};

type CpnuProcesoResumen = {
  idProceso: number;
  idConexion?: number;
  llaveProceso: string;
  fechaProceso?: string | null;
  fechaUltimaActuacion?: string | null;
  despacho?: string | null;
  departamento?: string | null;
  sujetosProcesales?: string | null;
  esPrivado?: boolean;
};

type CpnuBusqueda = {
  procesos?: CpnuProcesoResumen[];
  paginacion?: Paginacion;
};

type CpnuDetalle = {
  idRegProceso?: number;
  llaveProceso?: string;
  esPrivado?: boolean;
  fechaProceso?: string | null;
  despacho?: string | null;
  ponente?: string | null;
  tipoProceso?: string | null;
  claseProceso?: string | null;
  subclaseProceso?: string | null;
  recurso?: string | null;
  ubicacion?: string | null;
  contenidoRadicacion?: string | null;
  ultimaActualizacion?: string | null;
};

type CpnuSujeto = {
  tipoSujeto?: string | null;
  nombreRazonSocial?: string | null;
  esEmplazado?: boolean;
};

type CpnuActuacion = {
  idRegActuacion?: number;
  consActuacion?: number;
  fechaActuacion?: string | null;
  actuacion?: string | null;
  anotacion?: string | null;
  fechaInicial?: string | null;
  fechaFinal?: string | null;
  fechaRegistro?: string | null;
  conDocumentos?: boolean;
};

/* ---------- Resultado limpio que usará Walaw ---------- */

export type ActuacionLimpia = {
  fecha: string | null;
  actuacion: string;
  anotacion: string | null;
  fechaInicioTermino: string | null;
  fechaFinTermino: string | null;
  fechaRegistro: string | null;
  tieneDocumentos: boolean;
};

export type ProcesoLimpio = {
  idProcesoCpnu: number;
  radicado: string;
  esPrivado: boolean;
  despacho: string | null;
  departamento: string | null;
  ponente: string | null;
  tipo: string | null;
  clase: string | null;
  subclase: string | null;
  recurso: string | null;
  ubicacion: string | null;
  fechaRadicacion: string | null;
  fechaUltimaActuacion: string | null;
  partes: { tipo: string; nombre: string }[];
  partesTexto: string | null;
  actuaciones: ActuacionLimpia[];
  totalActuaciones: number;
};

export type ResultadoCpnu = {
  fuente: "cpnu";
  radicado: string;
  encontrado: boolean;
  procesos: ProcesoLimpio[];
  consultadoEn: string;
  duracionMs: number;
  llamadas: LlamadaLog[];
};

const limpiar = (s: string | null | undefined) => {
  const t = s?.replace(/\s+/g, " ").trim();
  return t ? t : null;
};

const soloFecha = (s: string | null | undefined) => (s ? s.slice(0, 10) : null);

export function esRadicadoValido(radicado: string) {
  return /^\d{23}$/.test(radicado);
}

export async function consultarRadicadoCpnu(radicado: string): Promise<ResultadoCpnu> {
  if (!esRadicadoValido(radicado)) {
    throw new Error("El radicado debe tener exactamente 23 dígitos");
  }
  const inicio = Date.now();
  const llamadas: LlamadaLog[] = [];

  let busqueda: CpnuBusqueda;
  try {
    busqueda = await getJson<CpnuBusqueda>(
      `/Procesos/Consulta/NumeroRadicacion?numero=${radicado}&SoloActivos=false&pagina=1`,
      llamadas
    );
  } catch (err) {
    // CPNU responde 404 cuando el radicado no existe (visto en la sonda del 2026-10-26).
    if (err instanceof CpnuError && err.status === 404) busqueda = { procesos: [] };
    else throw err;
  }

  const procesos: ProcesoLimpio[] = [];
  for (const p of busqueda.procesos ?? []) {
    await esperar(PAUSA_ENTRE_LLAMADAS_MS);
    const detalle = await getJson<CpnuDetalle>(`/Proceso/Detalle/${p.idProceso}`, llamadas);

    await esperar(PAUSA_ENTRE_LLAMADAS_MS);
    const sujetosResp = await getJson<{ sujetos?: CpnuSujeto[] }>(
      `/Proceso/Sujetos/${p.idProceso}?pagina=1`,
      llamadas
    );

    const actuaciones: CpnuActuacion[] = [];
    for (let pagina = 1; pagina <= MAX_PAGINAS_ACTUACIONES; pagina++) {
      await esperar(PAUSA_ENTRE_LLAMADAS_MS);
      const resp = await getJson<{ actuaciones?: CpnuActuacion[]; paginacion?: Paginacion }>(
        `/Proceso/Actuaciones/${p.idProceso}?pagina=${pagina}`,
        llamadas
      );
      actuaciones.push(...(resp.actuaciones ?? []));
      const totalPaginas = resp.paginacion?.cantidadPaginas ?? 1;
      if (pagina >= totalPaginas) break;
    }

    procesos.push({
      idProcesoCpnu: p.idProceso,
      radicado: p.llaveProceso,
      esPrivado: Boolean(p.esPrivado ?? detalle.esPrivado),
      despacho: limpiar(detalle.despacho ?? p.despacho),
      departamento: limpiar(p.departamento),
      ponente: limpiar(detalle.ponente),
      tipo: limpiar(detalle.tipoProceso),
      clase: limpiar(detalle.claseProceso),
      subclase: limpiar(detalle.subclaseProceso),
      recurso: limpiar(detalle.recurso),
      ubicacion: limpiar(detalle.ubicacion),
      fechaRadicacion: soloFecha(detalle.fechaProceso ?? p.fechaProceso),
      fechaUltimaActuacion: soloFecha(p.fechaUltimaActuacion),
      partes: (sujetosResp.sujetos ?? [])
        .filter((s) => limpiar(s.nombreRazonSocial))
        .map((s) => ({ tipo: limpiar(s.tipoSujeto) ?? "Sin tipo", nombre: limpiar(s.nombreRazonSocial)! })),
      partesTexto: limpiar(p.sujetosProcesales),
      actuaciones: actuaciones.map((a) => ({
        fecha: soloFecha(a.fechaActuacion),
        actuacion: limpiar(a.actuacion) ?? "(sin descripción)",
        anotacion: limpiar(a.anotacion),
        fechaInicioTermino: soloFecha(a.fechaInicial),
        fechaFinTermino: soloFecha(a.fechaFinal),
        fechaRegistro: soloFecha(a.fechaRegistro),
        tieneDocumentos: Boolean(a.conDocumentos),
      })),
      totalActuaciones: actuaciones.length,
    });
  }

  return {
    fuente: "cpnu",
    radicado,
    encontrado: procesos.length > 0,
    procesos,
    consultadoEn: new Date().toISOString(),
    duracionMs: Date.now() - inicio,
    llamadas,
  };
}
