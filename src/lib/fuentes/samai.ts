import type { Conector } from "./tipos";

/**
 * SAMAI (Consejo de Estado). Pendiente de la decisión de Oscar (docs/fuentes/samai.md):
 * su firewall bloquea a los robots que se identifican. Mientras tanto NO se inventan datos:
 * el proceso queda "no consultado" con un mensaje claro.
 */
export const conectorSamai: Conector = {
  fuente: "samai",
  async consultarProceso() {
    return {
      estado: "error",
      error: "La consulta automática en SAMAI todavía no está disponible. Revisa este proceso en samai.consejodeestado.gov.co.",
      llamadas: 0,
      duracionMs: 0,
    };
  },
};
