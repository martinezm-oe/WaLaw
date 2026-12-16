/**
 * PLANES Y PRECIOS DE WALAW
 * ⚠️ Precios SUGERIDOS, pendientes de aprobación de Oscar (decisión de negocio).
 * Para cambiarlos basta editar este archivo: la página de planes se actualiza sola.
 */
import { MINUTOS_POR_CONSULTA } from "@/lib/monitor-consultas";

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
    incluye: ["Revisión en la Rama Judicial cada madrugada y cada tarde", "Correo diario antes de las 8:00 a. m.", "Exportes a Excel"],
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

export function mensualDe(plan: string) {
  return PLANES.find((p) => p.id === plan)?.mensual ?? 0;
}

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


/** Días hábiles aproximados en un mes (para estimar el tiempo de revisar a mano). */
export const DIAS_HABILES_MES = 22;

export type Simulacion = {
  plan: Plan;
  mensual: number;
  anual: number;
  /** Lo que se ahorra pagando el año frente a 12 meses */
  ahorroAnual: number;
  /** Costo por proceso al mes (con los procesos que indicó el bufete) */
  porProceso: number;
  /** Horas al mes que tomaría revisar esos procesos a mano, una vez por día hábil */
  horasManuales: number;
};

/**
 * Simulador de precios: el plan más económico que cubre los procesos y las personas del bufete.
 * Devuelve null si nada alcanza (más de lo que cubre el plan más grande): ahí toca hablar.
 */
export function simularPlan(procesos: number, personas = 1, minutosPorConsulta = MINUTOS_POR_CONSULTA): Simulacion | null {
  const n = Math.max(1, Math.round(procesos || 0));
  const gente = Math.max(1, Math.round(personas || 0));
  const plan = PLANES.find((p) => p.procesos >= n && (p.usuarios === "ilimitados" || p.usuarios >= gente));
  if (!plan) return null;
  const anual = precioAnual(plan);
  return {
    plan,
    mensual: plan.mensual,
    anual,
    ahorroAnual: plan.mensual * 12 - anual,
    porProceso: Math.round(plan.mensual / n),
    horasManuales: Math.round((n * minutosPorConsulta * DIAS_HABILES_MES) / 60),
  };
}
