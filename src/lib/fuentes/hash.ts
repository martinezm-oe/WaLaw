import { createHash } from "node:crypto";

type Contenido = {
  fecha: string | null;
  actuacion: string;
  anotacion: string | null;
  fechaRegistro: string | null;
};

const norm = (s: string | null) => (s ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Asigna a cada actuación una huella basada en su CONTENIDO (no en el id de la fuente,
 * que puede cambiar si el juzgado migra de sistema). Si hay dos actuaciones idénticas
 * el mismo día, se distinguen por el orden en que aparecen ("#1", "#2"…).
 */
export function asignarHashes<T extends Contenido>(fuente: string, actuaciones: T[]): (T & { hash: string })[] {
  const vistos = new Map<string, number>();
  // Se recorren de la más vieja a la más nueva para que el número de repetición no cambie
  // cuando llegan actuaciones nuevas (que siempre aparecen arriba).
  const resultado = new Array<T & { hash: string }>(actuaciones.length);
  for (let i = actuaciones.length - 1; i >= 0; i--) {
    const a = actuaciones[i];
    const clave = [fuente, a.fecha ?? "", norm(a.actuacion), norm(a.anotacion), a.fechaRegistro ?? ""].join("|");
    const n = (vistos.get(clave) ?? 0) + 1;
    vistos.set(clave, n);
    const hash = createHash("sha256").update(`${clave}#${n}`).digest("hex").slice(0, 32);
    resultado[i] = { ...a, hash };
  }
  return resultado;
}
