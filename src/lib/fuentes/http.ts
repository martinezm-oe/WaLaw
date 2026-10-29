/**
 * Cliente HTTP respetuoso para fuentes judiciales:
 *  - User-Agent identificable
 *  - tiempo máximo por llamada
 *  - reintentos con espera creciente ante errores de red, 429 y 5xx
 *  - pausa mínima entre llamadas a la misma fuente
 */

export const USER_AGENT = "WalawBot/1.0 (+https://walaw-ten.vercel.app; vigilancia de procesos judiciales)";

export class ErrorFuente extends Error {
  constructor(
    message: string,
    public readonly status: number | null,
    public readonly detalle?: string
  ) {
    super(message);
    this.name = "ErrorFuente";
  }
}

export type OpcionesHttp = {
  timeoutMs?: number;
  reintentos?: number;
  /** Espera base entre reintentos (se duplica en cada intento) */
  esperaBaseMs?: number;
  /** Pausa mínima entre dos llamadas consecutivas a la misma fuente */
  pausaMs?: number;
};

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function describir(err: unknown) {
  if (!(err instanceof Error)) return String(err);
  const causa = (err as Error & { cause?: { code?: string } }).cause;
  if (err.name === "TimeoutError") return "La fuente no respondió a tiempo";
  return [err.message, causa?.code].filter(Boolean).join(" · ");
}

export function crearClienteJson(base: string, opciones: OpcionesHttp = {}) {
  const { timeoutMs = 20_000, reintentos = 2, esperaBaseMs = 1_000, pausaMs = 300 } = opciones;
  let ultimaLlamada = 0;
  let llamadas = 0;

  /** `limite` (epoch ms, opcional): ninguna llamada pasa de esa hora; si no alcanza el tiempo, error "sin tiempo" */
  async function pedir(ruta: string, tipo: "json" | "texto", limite?: number): Promise<unknown> {
    let ultimoError: ErrorFuente | null = null;
    for (let intento = 0; intento <= reintentos; intento++) {
      if (intento > 0) await esperar(esperaBaseMs * 2 ** (intento - 1));
      const espera = ultimaLlamada + pausaMs - Date.now();
      if (espera > 0) await esperar(espera);
      const restante = limite === undefined ? timeoutMs : Math.min(timeoutMs, limite - Date.now());
      if (restante < 1_000) throw new ErrorFuente("No alcanzó el tiempo para consultar la fuente", null, "sin tiempo");
      ultimaLlamada = Date.now();
      llamadas++;

      let res: Response;
      try {
        res = await fetch(base + ruta, {
          headers: { Accept: tipo === "json" ? "application/json" : "text/html", "User-Agent": USER_AGENT },
          signal: AbortSignal.timeout(restante),
          cache: "no-store",
        });
      } catch (err) {
        // Se acabó el tiempo de la función (no es que la fuente esté caída): no tiene sentido reintentar
        if (limite !== undefined && Date.now() >= limite - 100) {
          throw new ErrorFuente("No alcanzó el tiempo para consultar la fuente", null, "sin tiempo");
        }
        ultimoError = new ErrorFuente("No se pudo conectar con la fuente", null, describir(err));
        continue;
      }

      if (res.ok) return tipo === "json" ? await res.json() : await res.text();

      const cuerpo = (await res.text().catch(() => "")).slice(0, 200);
      ultimoError = new ErrorFuente(`La fuente respondió HTTP ${res.status}`, res.status, cuerpo);
      // Un 4xx (salvo 429) no se arregla reintentando
      if (res.status < 500 && res.status !== 429) break;
    }
    throw ultimoError!;
  }

  /** `limite` (epoch ms, opcional): hora máxima; la llamada se corta antes para no pasar el tiempo de Vercel */
  const get = <T>(ruta: string, limite?: number) => pedir(ruta, "json", limite) as Promise<T>;
  /** Para fuentes que publican páginas web (HTML) en vez de una API */
  const getTexto = (ruta: string, limite?: number) => pedir(ruta, "texto", limite) as Promise<string>;

  return { get, getTexto, llamadas: () => llamadas };
}
