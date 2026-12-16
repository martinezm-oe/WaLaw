/**
 * Conector CPNU — Consulta de Procesos Nacional Unificada (Rama Judicial).
 * Endpoints y campos verificados en el spike del 26-oct-2026 (docs/fuentes/cpnu.md).
 *
 * Un radicado puede tener varias entradas en CPNU (una por instancia/despacho).
 * Walaw las une: datos generales de la entrada con la actuación más reciente y
 * todas las actuaciones de todas las entradas.
 */
import { asignarHashes } from "./hash";
import { crearClienteJson, ErrorFuente, type OpcionesHttp } from "./http";
import type { ActuacionFuente, Conector, DatosProceso, OpcionesConsulta, ResultadoConsulta } from "./tipos";

export const CPNU_BASE = "https://consultaprocesos.ramajudicial.gov.co:448/api/v2";
/** Cuando la Rama responde tan lento que la consulta no alcanza a terminar dentro del tiempo de la función */
export const MENSAJE_LENTA =
  "La Rama Judicial respondió muy lento y la consulta no alcanzó a terminar.";

const MAX_PAGINAS = 15; // 15 × 40 = 600 actuaciones en la carga inicial

type Paginacion = { cantidadPaginas?: number | null };

type CpnuEntrada = {
  idProceso: number;
  llaveProceso: string;
  fechaProceso?: string | null;
  fechaUltimaActuacion?: string | null;
  despacho?: string | null;
  departamento?: string | null;
  sujetosProcesales?: string | null;
  esPrivado?: boolean | null;
};

type CpnuDetalle = {
  despacho?: string | null;
  ponente?: string | null;
  tipoProceso?: string | null;
  claseProceso?: string | null;
  subclaseProceso?: string | null;
  esPrivado?: boolean | null;
};

type CpnuActuacion = {
  idRegActuacion?: number | null;
  fechaActuacion?: string | null;
  actuacion?: string | null;
  anotacion?: string | null;
  fechaInicial?: string | null;
  fechaFinal?: string | null;
  fechaRegistro?: string | null;
  conDocumentos?: boolean | null;
};

/** Quita espacios, saltos de línea y tabulaciones sobrantes. */
export function limpiar(s: string | null | undefined): string | null {
  const t = s?.replace(/\s+/g, " ").trim();
  return t ? t : null;
}

const soloFecha = (s: string | null | undefined) => (s ? s.slice(0, 10) : null);

/** Texto con el que empiezan los errores de formato (la sonda diaria de GitHub lo busca para alertar). */
export const PREFIJO_FORMATO = "La Rama Judicial cambió el formato de su respuesta";

/**
 * Si la Rama cambia el formato (renombra campos, cambia la estructura), es peor seguir “como si nada”:
 * el proceso se vería “Al día” sin actuaciones nuevas. Mejor fallar y marcarlo como “No consultado”.
 */
export class FormatoInesperado extends Error {
  constructor(detalle: string) {
    super(`${PREFIJO_FORMATO} (${detalle}). Walaw no lo consultó para no mostrar datos incompletos.`);
  }
}
function exigir(condicion: unknown, detalle: string): asserts condicion {
  if (!condicion) throw new FormatoInesperado(detalle);
}
/** ¿Es la respuesta de la Rama para un proceso que aún no tiene actuaciones? */
function esSinActuaciones(err: unknown) {
  return err instanceof ErrorFuente && err.status === 404 && /no se encontraron actuaciones/i.test(err.detalle ?? "");
}
const esFecha = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}/.test(s);

// CPNU_BASE_URL solo se usa en desarrollo/pruebas para apuntar a un CPNU falso
export function crearConectorCpnu(http: OpcionesHttp = {}, base = process.env.CPNU_BASE_URL || CPNU_BASE): Conector {
  return {
    fuente: "cpnu",
    async consultarProceso(radicado: string, opciones: OpcionesConsulta = {}): Promise<ResultadoConsulta> {
      const inicio = Date.now();
      const cliente = crearClienteJson(base, http);
      const fin = () => ({ llamadas: cliente.llamadas(), duracionMs: Date.now() - inicio });

      try {
        let entradas: CpnuEntrada[];
        try {
          const r = await cliente.get<{ procesos?: CpnuEntrada[] }>(
            `/Procesos/Consulta/NumeroRadicacion?numero=${radicado}&SoloActivos=false&pagina=1`,
            opciones.limite
          );
          exigir(r && Array.isArray(r.procesos), "la búsqueda por radicado no trae la lista de procesos");
          entradas = r.procesos.filter((p) => p.llaveProceso === radicado);
          for (const e of entradas) exigir(typeof e.idProceso === "number", "un proceso llegó sin su identificador");
        } catch (err) {
          // CPNU responde 404 cuando el radicado no existe
          if (err instanceof ErrorFuente && err.status === 404) entradas = [];
          else throw err;
        }
        if (entradas.length === 0) return { estado: "no_encontrado", ...fin() };

        // La entrada "principal" es la que tiene la actuación más reciente
        const ordenadas = [...entradas].sort((a, b) =>
          (b.fechaUltimaActuacion ?? "").localeCompare(a.fechaUltimaActuacion ?? "")
        );
        const principal = ordenadas[0];
        const fechaUltima = soloFecha(principal.fechaUltimaActuacion);
        const esPrivado = entradas.every((e) => e.esPrivado);

        const datosBase: DatosProceso = {
          idProcesoFuente: principal.idProceso,
          despacho: limpiar(principal.despacho),
          departamento: limpiar(principal.departamento),
          ponente: null,
          tipo: null,
          clase: null,
          subclase: null,
          partes: limpiar(principal.sujetosProcesales),
          esPrivado,
          fechaUltimaActuacion: fechaUltima,
        };

        // Proceso privado: CPNU no muestra detalle ni actuaciones
        if (esPrivado) return { estado: "ok", datos: datosBase, actuaciones: [], ...fin() };

        // El detalle (juez, clase…) casi nunca cambia: solo se pide si hubo movimiento o es la primera vez.
        // OJO: las actuaciones SÍ se piden siempre (página 1), porque un juzgado puede registrar hoy una
        // actuación con fecha de días atrás y entonces "fechaUltimaActuacion" no cambia.
        const huboMovimiento =
          opciones.completa || !opciones.fechaUltimaConocida || fechaUltima !== opciones.fechaUltimaConocida;
        let datos = datosBase;
        if (huboMovimiento) {
          const detalle = await cliente.get<CpnuDetalle>(`/Proceso/Detalle/${principal.idProceso}`, opciones.limite);
          datos = {
            ...datosBase,
            despacho: limpiar(detalle.despacho) ?? datosBase.despacho,
            ponente: limpiar(detalle.ponente),
            tipo: limpiar(detalle.tipoProceso),
            clase: limpiar(detalle.claseProceso),
            subclase: limpiar(detalle.subclaseProceso),
          };
        }

        const crudas: CpnuActuacion[] = [];
        let historialIncompleto = false;
        for (const entrada of ordenadas.filter((e) => !e.esPrivado)) {
          const maxPaginas = opciones.completa ? MAX_PAGINAS : 1;
          for (let pagina = 1; pagina <= maxPaginas; pagina++) {
            let r: { actuaciones?: CpnuActuacion[]; paginacion?: Paginacion };
            try {
              r = await cliente.get<{ actuaciones?: CpnuActuacion[]; paginacion?: Paginacion }>(
                `/Proceso/Actuaciones/${entrada.idProceso}?pagina=${pagina}`,
                opciones.limite
              );
            } catch (err) {
              // Proceso nuevo, sin actuaciones todavía: la Rama responde 404 "No se encontraron Actuaciones
              // para el Proceso". No es una falla: el proceso existe y simplemente aún no tiene actuaciones.
              if (pagina === 1 && esSinActuaciones(err)) break;
              throw err;
            }
            exigir(r && Array.isArray(r.actuaciones), "la lista de actuaciones no llegó");
            // Alguna actuación suelta puede venir incompleta, pero si NINGUNA trae nombre o fecha,
            // es que la Rama cambió esos campos
            if (r.actuaciones.length > 0) {
              exigir(r.actuaciones.some((a) => typeof a.actuacion === "string"), "las actuaciones llegaron sin nombre");
              exigir(r.actuaciones.some((a) => esFecha(a.fechaActuacion)), "las actuaciones llegaron sin fecha");
            }
            // Si la Rama dice que hubo una última actuación, la página 1 no puede venir vacía
            if (pagina === 1 && entrada.fechaUltimaActuacion) {
              exigir(r.actuaciones.length > 0, "el proceso tiene actuaciones pero la lista llegó vacía");
            }
            crudas.push(...r.actuaciones);
            if (pagina >= (r.paginacion?.cantidadPaginas ?? 1)) break;
            if (pagina === maxPaginas && opciones.completa) historialIncompleto = true;
          }
        }

        const actuaciones: ActuacionFuente[] = asignarHashes(
          "cpnu",
          crudas
            .map((a) => ({
              fecha: soloFecha(a.fechaActuacion),
              actuacion: limpiar(a.actuacion) ?? "(sin descripción)",
              anotacion: limpiar(a.anotacion),
              fechaInicioTermino: soloFecha(a.fechaInicial),
              fechaFinTermino: soloFecha(a.fechaFinal),
              fechaRegistro: soloFecha(a.fechaRegistro),
              conDocumentos: Boolean(a.conDocumentos),
              idFuente: a.idRegActuacion ?? null,
            }))
            // De la más nueva a la más vieja, como las muestra la Rama
            .sort((a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? ""))
        );

        return { estado: "ok", datos, actuaciones, historialIncompleto, ...fin() };
      } catch (err) {
        const mensaje =
          err instanceof FormatoInesperado
            ? err.message
            : err instanceof ErrorFuente && err.detalle === "sin tiempo"
            ? MENSAJE_LENTA
            : err instanceof ErrorFuente
            ? `${err.message}${err.status && err.status >= 500 ? " (la Rama Judicial está caída o saturada)" : ""}`
            : err instanceof Error
              ? err.message
              : String(err);
        return { estado: "error", error: mensaje, ...fin() };
      }
    },
  };
}
