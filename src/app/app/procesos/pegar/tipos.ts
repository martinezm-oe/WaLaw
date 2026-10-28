/** Radicados que no se registraron en una carga pegada, y por qué. */
export type MotivoOmitido = "invalido" | "repetido" | "registrado" | "sin_cupo" | "excedente" | "fallo";

export type Omitido = { radicado: string; motivo: MotivoOmitido; detalle?: string };

export const MOTIVOS: Record<MotivoOmitido, string> = {
  invalido: "Radicado inválido",
  repetido: "Repetido en lo pegado (se registró una vez)",
  registrado: "Ya estaba registrado en el bufete",
  sin_cupo: "No cabe en tu plan",
  excedente: "Pasa el máximo por tanda",
  fallo: "No se pudo guardar; intenta de nuevo",
};

/** Resultado de cada radicado en el informe final. */
export const RESULTADOS: Record<string, string> = {
  ok: "Encontrado y vigilado",
  no_encontrado: "No encontrado en la fuente",
  error: "No consultado (el robot lo reintenta)",
  pendiente: "Pendiente de primera consulta",
};
