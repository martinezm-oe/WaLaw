/** Mensaje para contarle al cliente cómo va su proceso (WhatsApp o correo). */
import { fechaCorta, radicadoLegible, resumenPartes, titulo } from "@/lib/formato";

type ProcesoParaCliente = { radicado: string; despacho: string | null; partes: string | null };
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
  if (consultado) lineas.push("", `(Según la Consulta de Procesos de la Rama Judicial, revisada el ${fechaCorta(consultado)}.)`);
  // Sin renglones vacíos repetidos (los datos que faltan dejan líneas vacías)
  return lineas
    .filter((l, i, arr) => l !== "" || (i > 0 && arr[i - 1] !== ""))
    .join("\n")
    .trim();
}
