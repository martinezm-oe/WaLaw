/**
 * Conector de Publicaciones Procesales (Rama Judicial): publicacionesprocesales.ramajudicial.gov.co
 *
 * Es una fuente COMPLEMENTARIA: los despachos publican allí sus estados, edictos y traslados
 * con los documentos (autos, sentencias) que notifican. No tiene API ni búsqueda por radicado:
 * se busca por DESPACHO (los 12 primeros dígitos del radicado) y rango de fechas, y en cada
 * publicación se revisan los NOMBRES de los documentos buscando el número del proceso
 * (p. ej. "2019-00450 Auto admite demanda.pdf"). No se leen los PDF ni se guardan copias:
 * solo el nombre, la fecha y el enlace público al documento.
 *
 * Respeto con la fuente (docs/fuentes/publicaciones.md): página pública (robots.txt lo permite),
 * User-Agent identificable, pausa entre llamadas, reintentos con espera creciente y un caché por
 * despacho para que diez procesos del mismo juzgado cuesten una sola búsqueda.
 */
import { crearClienteJson, ErrorFuente, type OpcionesHttp } from "./http";

/** Dirección pública (los enlaces que se guardan SIEMPRE apuntan aquí, también en pruebas) */
export const PUBLICACIONES_PUBLICA = "https://publicacionesprocesales.ramajudicial.gov.co";
const RUTA = "/web/publicaciones-procesales/inicio";
const PORTLET = "co_com_avanti_efectosProcesales_PublicacionesEfectosProcesalesPortletV2_INSTANCE_BIyXQFHVaYaq";
const NS = `_${PORTLET}_`;
const POR_PAGINA = 50;
const MAX_PAGINAS = 3;
/** Más publicaciones que esto en el rango = algo raro (no se piden más detalles) */
const MAX_DETALLES = 40;

/** Días hacia atrás que se revisan: al activar la fuente y en cada revisión del robot */
export const DIAS_INICIAL = 15;
export const DIAS_DIARIO = 5;

export type Publicacion = { articleId: string; titulo: string; fecha: string | null; ruta: string };
export type DocumentoPublicado = { uuid: string; nombre: string; ruta: string };
export type PublicacionConDocumentos = Publicacion & { documentos: DocumentoPublicado[] };

/** Un documento publicado que lleva el número del proceso */
export type Hallazgo = {
  fecha: string | null;
  actuacion: string;
  anotacion: string;
  enlace: string;
  hash: string;
};

export type ResultadoPublicaciones =
  | { estado: "ok"; hallazgos: Hallazgo[]; publicaciones: number; llamadas: number; duracionMs: number }
  | { estado: "error"; error: string; llamadas: number; duracionMs: number; /** No alcanzó a preguntar (límite de tiempo) */ sinTiempo?: boolean };

// ---------------------------------------------------------------------
// Radicado → despacho y número del proceso
// ---------------------------------------------------------------------

/** Código del despacho: los 12 primeros dígitos del radicado (departamento, municipio, entidad, especialidad, despacho) */
export function despachoDeRadicado(radicado: string) {
  return radicado.slice(0, 12);
}

/**
 * ¿El nombre de un documento corresponde a este proceso?
 * Acepta "2019-00450", "2019-450", "201900450", "2019 00450", "2019_00450" y el radicado completo
 * (con o sin los dos dígitos del recurso). No confunde "2019-00450" con "2019-004501".
 */
export function mencionaRadicado(texto: string, radicado: string) {
  const anio = radicado.slice(12, 16);
  const consecutivo = Number(radicado.slice(16, 21));
  if (!consecutivo) return false;
  const soloDigitos = texto.replace(/[\s.\-_]/g, "");
  if (soloDigitos.includes(radicado) || soloDigitos.includes(radicado.slice(0, 21))) return true;
  return new RegExp(`(?<!\\d)${anio}\\s*[-_.]?\\s*0*${consecutivo}(?!\\d)`).test(texto);
}

/** "2019-00450 Auto Admite Demanda.pdf" → "Auto admite demanda" (sin el número ni la extensión) */
export function nombreLegible(nombre: string, radicado: string) {
  const anio = radicado.slice(12, 16);
  const consecutivo = Number(radicado.slice(16, 21));
  let t = nombre.replace(/\.(pdf|docx?|xlsx?|jpe?g|png|tiff?|zip)$/i, "");
  t = t.replace(radicado, "").replace(radicado.slice(0, 21), "");
  t = t.replace(new RegExp(`(?<!\\d)${anio}\\s*[-_.]?\\s*0*${consecutivo}(?!\\d)`), "");
  t = t.replace(/\(\d+\)\s*$/, "").replace(/[_]+/g, " ").replace(/^[\s\-–.,:;]+|[\s\-–.,:;]+$/g, "").replace(/\s+/g, " ");
  if (!t) return "Documento publicado";
  // Muchos nombres vienen En Mayúscula Inicial: se deja como frase
  const palabras = t.split(" ");
  const tipoTitulo = palabras.length > 1 && palabras.filter((p) => /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+$/.test(p)).length >= palabras.length / 2;
  const frase = tipoTitulo || t === t.toUpperCase() ? t.toLowerCase() : t;
  return frase.charAt(0).toUpperCase() + frase.slice(1);
}

// ---------------------------------------------------------------------
// Lectura de las páginas (HTML)
// ---------------------------------------------------------------------

const ENTIDADES: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
const TILDES: Record<string, string> = { a: "á", e: "é", i: "í", o: "ó", u: "ú", A: "Á", E: "É", I: "Í", O: "Ó", U: "Ú" };
export function decodificar(texto: string) {
  return texto
    .replace(/&(amp|quot|apos|lt|gt|nbsp);/g, (_, e: string) => ENTIDADES[e])
    .replace(/&([aeiouAEIOU])acute;/g, (_, v: string) => TILDES[v])
    .replace(/&([nN])tilde;/g, (_, n: string) => (n === "n" ? "ñ" : "Ñ"))
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)));
}

/** Deja solo la ruta (sin dominio ni puerto): así funciona igual con la fuente real y con la falsa de pruebas */
function soloRuta(href: string) {
  const u = new URL(decodificar(href), PUBLICACIONES_PUBLICA);
  return u.pathname + u.search;
}

/** Resultados de una búsqueda: cada publicación con su título, fecha y enlace al detalle. */
export function leerListado(html: string, despacho: string): { publicaciones: Publicacion[]; total: number | null } {
  const enlaces = [...html.matchAll(/<a\s[^>]*href="([^"]*articleId=(\d+)[^"]*)"[^>]*title="Ver ([^"]+)"/g)];
  const publicaciones: Publicacion[] = [];
  const vistos = new Set<string>();
  enlaces.forEach((m, i) => {
    const articleId = m[2];
    if (vistos.has(articleId)) return;
    vistos.add(articleId);
    // El bloque de la publicación va hasta el siguiente enlace de OTRA publicación
    const siguiente = enlaces.slice(i + 1).find((x) => x[2] !== articleId);
    const bloque = html.slice(m.index, siguiente?.index ?? m.index + 5000);
    // Solo publicaciones de ESTE despacho (la búsqueda ya filtra; esto es una verificación)
    const codigo = /Despacho:\s*(?:<[^>]*>\s*)*(\d{12})/.exec(bloque)?.[1];
    if (codigo && codigo !== despacho) return;
    const fecha = /Fecha de Publicaci[oó]n:?\s*(?:<[^>]*>\s*)*(\d{4}-\d{2}-\d{2})/.exec(bloque)?.[1] ?? null;
    publicaciones.push({ articleId, titulo: decodificar(m[3]).trim(), fecha, ruta: soloRuta(m[1]) });
  });
  const total = /Mostrando\s+([\d.]+)\s+resultados?/.exec(html)?.[1];
  return { publicaciones, total: total ? Number(total.replace(/\./g, "")) : null };
}

/** Documentos de una publicación (nombre y enlace público). */
export function leerDetalle(html: string): DocumentoPublicado[] {
  const docs: DocumentoPublicado[] = [];
  const vistos = new Set<string>();
  for (const m of html.matchAll(/<a\s[^>]*href="([^"]*document_library\/get_file\?[^"]*uuid=([0-9a-f-]+)[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const uuid = m[2];
    if (vistos.has(uuid)) continue;
    vistos.add(uuid);
    const nombre = decodificar(m[3].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
    if (nombre) docs.push({ uuid, nombre, ruta: soloRuta(m[1]) });
  }
  return docs;
}

/** ¿La página es la que esperamos? (si la Rama cambia el portal, mejor un error claro que "sin novedades") */
function esPaginaDelPortal(html: string) {
  return html.includes(PORTLET) || html.includes("Publicaciones Procesales");
}

// ---------------------------------------------------------------------
// Conector
// ---------------------------------------------------------------------

function fechaMenosDias(hasta: string, dias: number) {
  const d = new Date(`${hasta}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

export function hoyEnBogota(ahora = new Date()) {
  return ahora.toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
}

function rutaBusqueda(despacho: string, desde: string, hasta: string, pagina: number) {
  const q = new URLSearchParams({
    p_p_id: PORTLET,
    p_p_lifecycle: "0",
    p_p_state: "normal",
    p_p_mode: "view",
    [`${NS}action`]: "busqueda",
    [`${NS}idDespacho`]: despacho,
    [`${NS}fechaInicio`]: desde,
    [`${NS}fechaFin`]: hasta,
    [`${NS}delta`]: String(POR_PAGINA),
  });
  if (pagina > 1) {
    q.set(`${NS}cur`, String(pagina));
    q.set(`${NS}resetCur`, "false");
  }
  return `${RUTA}?${q}`;
}

type Cache = Map<string, { vence: number; valor: Promise<PublicacionConDocumentos[]> }>;
/** Cuánto se reutiliza la búsqueda de un despacho (el robot consulta seguidos los procesos de un bufete) */
const segundosCache = () => {
  const forzado = process.env.PUBLICACIONES_CACHE_SEGUNDOS; // solo pruebas
  return forzado !== undefined && forzado !== "" ? Number(forzado) : 10 * 60;
};

// PUBLICACIONES_BASE_URL solo se usa en desarrollo/pruebas para apuntar a una fuente falsa
export function crearConectorPublicaciones(http: OpcionesHttp = {}, base = process.env.PUBLICACIONES_BASE_URL || PUBLICACIONES_PUBLICA) {
  // Un solo cliente para toda la ejecución: la pausa entre llamadas vale para todos los procesos
  // El portal a veces tarda más de un minuto: sin reintentos en la misma consulta (el robot vuelve en la
  // siguiente revisión) y con un tope por llamada para no pasar del límite de 60 s de Vercel.
  const cliente = crearClienteJson(base, { timeoutMs: 25_000, reintentos: 0, esperaBaseMs: 1_500, pausaMs: 500, ...http });
  const cache: Cache = new Map();

  /** Publicaciones (con sus documentos) de un despacho en un rango de fechas. */
  async function publicacionesDelDespacho(despacho: string, desde: string, hasta: string, limite?: number) {
    const clave = `${despacho}|${desde}|${hasta}`;
    const enCache = cache.get(clave);
    if (enCache && enCache.vence > Date.now()) return enCache.valor;
    const valor = (async () => {
      const publicaciones: Publicacion[] = [];
      for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
        const html = await cliente.getTexto(rutaBusqueda(despacho, desde, hasta, pagina), limite);
        if (!esPaginaDelPortal(html)) throw new ErrorFuente("La página de Publicaciones Procesales cambió de formato", null);
        const { publicaciones: lote, total } = leerListado(html, despacho);
        const nuevas = lote.filter((p) => !publicaciones.some((x) => x.articleId === p.articleId));
        publicaciones.push(...nuevas);
        if (nuevas.length === 0 || total === null || publicaciones.length >= total) break;
      }
      const conDocumentos: PublicacionConDocumentos[] = [];
      for (const p of publicaciones.slice(0, MAX_DETALLES)) {
        const html = await cliente.getTexto(p.ruta, limite);
        if (!esPaginaDelPortal(html)) throw new ErrorFuente("La página de Publicaciones Procesales cambió de formato", null);
        conDocumentos.push({ ...p, documentos: leerDetalle(html) });
      }
      return conDocumentos;
    })();
    cache.set(clave, { vence: Date.now() + segundosCache() * 1000, valor });
    // Un error no se queda en el caché: la siguiente consulta lo vuelve a intentar
    valor.catch(() => cache.delete(clave));
    return valor;
  }

  /** Busca los documentos publicados para un radicado en los últimos `dias` días. */
  async function consultarRadicado(
    radicado: string,
    opciones: { dias: number; hoy?: string; /** epoch ms: hora máxima para terminar */ limite?: number }
  ): Promise<ResultadoPublicaciones> {
    const inicio = Date.now();
    const llamadasAntes = cliente.llamadas();
    const hasta = opciones.hoy ?? hoyEnBogota();
    const desde = fechaMenosDias(hasta, opciones.dias);
    try {
      const pubs = await publicacionesDelDespacho(despachoDeRadicado(radicado), desde, hasta, opciones.limite);
      const hallazgos: Hallazgo[] = [];
      for (const p of pubs) {
        for (const d of p.documentos) {
          if (!mencionaRadicado(d.nombre, radicado)) continue;
          hallazgos.push({
            fecha: p.fecha,
            actuacion: nombreLegible(d.nombre, radicado),
            anotacion: `${p.titulo} · Publicaciones procesales`,
            enlace: PUBLICACIONES_PUBLICA + d.ruta,
            hash: `pub:${d.uuid}`,
          });
        }
      }
      return { estado: "ok", hallazgos, publicaciones: pubs.length, llamadas: cliente.llamadas() - llamadasAntes, duracionMs: Date.now() - inicio };
    } catch (err) {
      const mensaje =
        err instanceof ErrorFuente
          ? err.status
            ? `Publicaciones Procesales respondió con error (HTTP ${err.status}).`
            : err.message.includes("formato")
              ? err.message + "."
              : err.detalle === "sin tiempo" || /a tiempo/.test(err.detalle ?? "")
                ? "Publicaciones Procesales no respondió a tiempo."
                : "Publicaciones Procesales no respondió."
          : "Error inesperado al leer Publicaciones Procesales.";
      const llamadas = cliente.llamadas() - llamadasAntes;
      const sinTiempo = err instanceof ErrorFuente && err.detalle === "sin tiempo" && llamadas === 0;
      return { estado: "error", error: mensaje, llamadas, duracionMs: Date.now() - inicio, ...(sinTiempo ? { sinTiempo } : {}) };
    }
  }

  return { consultarRadicado, publicacionesDelDespacho };
}

export type ConectorPublicaciones = ReturnType<typeof crearConectorPublicaciones>;

let compartido: ConectorPublicaciones | null = null;
/** Conector compartido por todo el proceso del servidor (mismo caché y misma pausa entre llamadas). */
export function conectorPublicaciones() {
  return (compartido ??= crearConectorPublicaciones());
}
