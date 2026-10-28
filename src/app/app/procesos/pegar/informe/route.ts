import { exportarInformeCarga, type FilaInformeCarga } from "@/lib/excel";
import { radicadoLegible, titulo } from "@/lib/formato";

import { descargaExcel } from "../../../reportes/descarga";
import { estadoDeLaCarga } from "../acciones";
import { MOTIVOS, RESULTADOS, type MotivoOmitido } from "../tipos";

/**
 * Descarga el informe de una carga pegada. Los procesos registrados se leen de nuevo de la base
 * (con la sesión: solo los del bufete); los omitidos vienen de la pantalla y solo se usan como texto.
 */
export async function POST(request: Request) {
  const form = await request.formData();
  let datos: { ids?: unknown; omitidos?: unknown } = {};
  try {
    datos = JSON.parse(String(form.get("datos") ?? "{}"));
  } catch {
    return new Response("Datos inválidos", { status: 400 });
  }
  const ids = Array.isArray(datos.ids) ? datos.ids.filter((x): x is string => typeof x === "string") : [];
  const registrados = await estadoDeLaCarga(ids);

  const filas: FilaInformeCarga[] = registrados.map((p) => ({
    radicado: radicadoLegible(p.radicado),
    resultado: RESULTADOS[p.estado] ?? p.estado,
    despacho: titulo(p.despacho),
    partes: p.partes ?? "",
    detalle: p.estado === "error" ? "La fuente no respondió; el robot lo vuelve a intentar." : "",
  }));

  const omitidos = Array.isArray(datos.omitidos) ? datos.omitidos.slice(0, 1000) : [];
  for (const o of omitidos as { radicado?: unknown; motivo?: unknown; detalle?: unknown }[]) {
    const motivo = String(o?.motivo ?? "") as MotivoOmitido;
    if (!(motivo in MOTIVOS)) continue;
    const radicado = String(o?.radicado ?? "").slice(0, 60);
    filas.push({
      radicado: radicadoLegible(radicado),
      resultado: MOTIVOS[motivo],
      despacho: "",
      partes: "",
      detalle: String(o?.detalle ?? "").slice(0, 200),
    });
  }

  return descargaExcel(await exportarInformeCarga(filas), "informe-carga");
}
