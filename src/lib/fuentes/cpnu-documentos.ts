/**
 * Documentos de una actuación en la CPNU (expediente digital que publica la Rama Judicial).
 *
 * Walaw NO guarda copias: pide la lista cuando el abogado la abre y enlaza al documento oficial.
 * Ver docs/fuentes/cpnu.md → "Documentos de las actuaciones".
 */
import { fechaCorta } from "@/lib/formato";

import { CPNU_BASE, limpiar } from "./cpnu";
import { crearClienteJson, ErrorFuente, type OpcionesHttp } from "./http";

export type DocumentoActuacion = {
  id: number;
  nombre: string;
  /** "PDF · cargado el 21 jul 2026" */
  descripcion: string | null;
  /** Enlace oficial de descarga en la Rama Judicial */
  url: string;
};

export type ResultadoDocumentos =
  | { estado: "ok"; documentos: DocumentoActuacion[] }
  | { estado: "error"; error: string };

// Formato verificado el 28-oct-2026 (sonda .github/workflows/sonda-documentos.yml):
// [{ idRegDocumento, idConexion, consActuacion, guidDocumento_SXXIW, nombre: "03AUTODECIDE.pdf",
//    descripcion: "Cargado el: 2026-07-21, tamaño: .59 KB", tipo: "pdf", fechaCarga: "2026-07-21T00:00:00" }]
// OJO: el "tamaño" de la descripción no es confiable (decía .59 KB y el PDF pesaba 617 KB): no se muestra.
type CpnuDocumento = {
  idRegDocumento?: number | null;
  nombre?: string | null;
  tipo?: string | null;
  fechaCarga?: string | null;
};

/** Base pública de los enlaces (siempre la oficial; en pruebas, la del CPNU falso). */
export function baseCpnu() {
  return process.env.CPNU_BASE_URL || CPNU_BASE;
}

export function urlDescarga(idDocumento: number, base = baseCpnu()) {
  return `${base}/Descarga/Documento/${idDocumento}`;
}

/** Nombre legible: guiones bajos como espacios ("AUTO_ADMITE.pdf" → "AUTO ADMITE.pdf"). */
function nombreLegible(nombre: string | null | undefined, i: number) {
  return limpiar(nombre?.replace(/_/g, " ")) ?? `Documento ${i + 1}`;
}

function describir(d: CpnuDocumento) {
  const tipo = limpiar(d.tipo)?.toUpperCase();
  const fecha = d.fechaCarga && /^\d{4}-\d{2}-\d{2}/.test(d.fechaCarga) ? `cargado el ${fechaCorta(d.fechaCarga.slice(0, 10))}` : null;
  return [tipo, fecha].filter(Boolean).join(" · ") || null;
}

export async function consultarDocumentosActuacion(
  idRegActuacion: number,
  http: OpcionesHttp = {},
  base = baseCpnu()
): Promise<ResultadoDocumentos> {
  // El abogado está esperando en pantalla: un solo reintento y tiempo corto
  const cliente = crearClienteJson(base, { timeoutMs: 15_000, reintentos: 1, ...http });
  try {
    const r = await cliente.get<CpnuDocumento[] | { documentos?: CpnuDocumento[] }>(
      `/Proceso/DocumentosActuacion/${idRegActuacion}`
    );
    const lista = Array.isArray(r) ? r : Array.isArray(r?.documentos) ? r.documentos : null;
    if (!lista) {
      return { estado: "error", error: "La Rama Judicial cambió el formato de la lista de documentos." };
    }
    const documentos = lista
      .filter((d): d is CpnuDocumento & { idRegDocumento: number } => typeof d?.idRegDocumento === "number")
      .map((d, i) => ({
        id: d.idRegDocumento,
        nombre: nombreLegible(d.nombre, i),
        descripcion: describir(d),
        url: urlDescarga(d.idRegDocumento, base),
      }));
    return { estado: "ok", documentos };
  } catch (err) {
    if (err instanceof ErrorFuente && err.status === 404) return { estado: "ok", documentos: [] };
    const caida = err instanceof ErrorFuente && (err.status === null || err.status >= 500);
    return {
      estado: "error",
      error: caida
        ? "La Rama Judicial no respondió en este momento. Intenta de nuevo en unos minutos."
        : "No se pudo consultar la lista de documentos en la Rama Judicial.",
    };
  }
}
