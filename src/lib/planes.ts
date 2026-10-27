/**
 * PLANES Y PRECIOS DE WALAW
 * ⚠️ Precios SUGERIDOS, pendientes de aprobación de Oscar (decisión de negocio).
 * Para cambiarlos basta editar este archivo: la página de planes se actualiza sola.
 */

export type Plan = {
  id: "basico" | "profesional" | "firma";
  nombre: string;
  para: string;
  procesos: number;
  usuarios: number | "ilimitados";
  /** Precio mensual en pesos colombianos (sin IVA) */
  mensual: number;
  destacado?: boolean;
  incluye: string[];
};

/** El plan anual cuesta 10 meses: 2 meses gratis (≈17 % de descuento). */
export const MESES_PAGADOS_EN_ANUAL = 10;

export const PLANES: Plan[] = [
  {
    id: "basico",
    nombre: "Básico",
    para: "Abogado independiente o bufete pequeño",
    procesos: 100,
    usuarios: 3,
    mensual: 149_000,
    incluye: ["Consulta diaria en la Rama Judicial", "Correo diario antes de las 8:00 a. m.", "Exportes a Excel"],
  },
  {
    id: "profesional",
    nombre: "Profesional",
    para: "Bufete en crecimiento",
    procesos: 500,
    usuarios: 10,
    mensual: 349_000,
    destacado: true,
    incluye: ["Todo lo del Básico", "Carga masiva desde Excel", "Resumen semanal para el administrador", "Informe de registro por abogado"],
  },
  {
    id: "firma",
    nombre: "Firma",
    para: "Firmas con alto volumen",
    procesos: 2_000,
    usuarios: "ilimitados",
    mensual: 749_000,
    incluye: ["Todo lo del Profesional", "Acompañamiento en la carga inicial", "Soporte prioritario"],
  },
];

export const pesos = (n: number) =>
  n.toLocaleString("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

export function precioAnual(p: Plan) {
  return p.mensual * MESES_PAGADOS_EN_ANUAL;
}

/** Durante la prueba gratuita se usan los límites del plan Profesional. */
export const PLAN_DE_PRUEBA: Plan["id"] = "profesional";

/** Cuántos procesos activos (no archivados) y cuántas personas permite el plan de un bufete. */
export function limitesDe(plan: Plan["id"] | "prueba") {
  const p = PLANES.find((x) => x.id === (plan === "prueba" ? PLAN_DE_PRUEBA : plan)) ?? PLANES[0];
  return { procesos: p.procesos, usuarios: p.usuarios === "ilimitados" ? Infinity : p.usuarios, nombre: p.nombre };
}

