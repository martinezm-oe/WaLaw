/** Mensaje para contarle al cliente cómo va su proceso (WhatsApp o correo). */
import type { EstadoConsulta } from "@/lib/db/tipos";
import { fechaCorta, fechaHoraConAnio, radicadoLegible, resumenPartes, titulo } from "@/lib/formato";

type ProcesoParaCliente = { radicado: string; despacho: string | null; partes: string | null; estado_consulta?: EstadoConsulta };
type ActuacionParaCliente = { fecha: string | null; actuacion: string; anotacion: string | null };

const recortar = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/**
 * No incluye el alias ni las notas: son internos del bufete y pueden tener cosas que el cliente no debe ver.
 * Solo información pública de la Consulta de Procesos.
 */
export function mensajeParaCliente(proceso: ProcesoParaCliente, actuaciones: ActuacionParaCliente[], consultado: string | null, cuantas = 3) {
  const partes = resumenPartes(proceso.partes);
  const lineas = [
    "Buen día. Le cuento cómo va su proceso:",
    "",
    partes ? `*${partes}*` : "",
    `Radicado: ${radicadoLegible(proceso.radicado)}`,
    proceso.despacho ? titulo(proceso.despacho) : "",
    "",
  ];
  const ultimas = actuaciones.slice(0, cuantas);
  if (ultimas.length === 0) {
    lineas.push("Por ahora el despacho no ha registrado actuaciones en la Consulta de Procesos.");
  } else {
    lineas.push(ultimas.length === 1 ? "Última actuación:" : "Últimas actuaciones:");
    for (const a of ultimas) {
      lineas.push(`• ${fechaCorta(a.fecha)} — ${a.actuacion}${a.anotacion ? `. ${recortar(a.anotacion, 220)}` : ""}`);
    }
  }
  // Si la última revisión falló, no se dice "revisada el …": las actuaciones podrían no estar al día
  const alDia = !proceso.estado_consulta || proceso.estado_consulta === "ok";
  if (consultado && alDia) lineas.push("", `(Según la Consulta de Procesos de la Rama Judicial, revisada el ${fechaCorta(consultado)}.)`);
  else if (ultimas.length > 0) lineas.push("", "(Según la Consulta de Procesos de la Rama Judicial.)");
  // Sin renglones vacíos repetidos (los datos que faltan dejan líneas vacías)
  return lineas
    .filter((l, i, arr) => l !== "" || (i > 0 && arr[i - 1] !== ""))
    .join("\n")
    .trim();
}

/**
 * Advertencia para el informe y el mensaje al cliente cuando la última revisión no trajo datos:
 * nunca se presenta información vieja como si fuera de hoy.
 */
export function advertenciaRevision(estado: EstadoConsulta, ultimaConsulta: string | null): string | null {
  if (estado === "ok") return null;
  if (estado === "pendiente") return "Este proceso aún no se ha consultado en la Rama Judicial: puede faltar información.";
  if (estado === "no_encontrado")
    return `La Consulta de Procesos no encontró este radicado en la última revisión (${fechaHoraConAnio(ultimaConsulta)}).`;
  return `La última revisión (${fechaHoraConAnio(ultimaConsulta)}) no se pudo completar porque la Rama Judicial no respondió: las actuaciones pueden no estar al día. Verifícalas en la Consulta de Procesos.`;
}
