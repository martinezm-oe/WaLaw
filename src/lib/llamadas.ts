import type { HorarioLlamada } from "@/lib/db/tipos";

/** Cómo se lee cada horario de "¿Te llamamos?" en una frase ("Te llamaremos en la mañana"). */
export const HORARIOS_LLAMADA: Record<HorarioLlamada, string> = {
  manana: "en la mañana",
  tarde: "en la tarde",
  cualquiera: "en el horario que puedas",
};

/** Teléfono colombiano o internacional razonable: 7 a 15 dígitos, con espacios, guiones o paréntesis. */
export function telefonoValido(telefono: string) {
  const digitos = telefono.replace(/\D/g, "");
  return /^\+?[0-9 ()-]{7,20}$/.test(telefono) && digitos.length >= 7 && digitos.length <= 15;
}
