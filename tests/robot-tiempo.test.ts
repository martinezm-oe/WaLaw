import { afterEach, describe, expect, it } from "vitest";

import { aunSePuedeReintentar, corteTarde, yaEsHoraDeLosCorreos } from "@/lib/robot";

// Horas en UTC: Bogotá es UTC-5 todo el año
const bogota = (hhmm: string) => new Date(`2026-10-28T${hhmm}:00-05:00`);

describe("yaEsHoraDeLosCorreos", () => {
  const antes = process.env.ROBOT_HORA_CORREOS;
  afterEach(() => {
    process.env.ROBOT_HORA_CORREOS = antes;
  });

  it("antes de las 7:40 a. m. (Bogotá) el robot sigue sin enviar", () => {
    delete process.env.ROBOT_HORA_CORREOS;
    expect(yaEsHoraDeLosCorreos(bogota("04:00"))).toBe(false);
    expect(yaEsHoraDeLosCorreos(bogota("07:39"))).toBe(false);
  });

  it("desde las 7:40 a. m. los correos salen aunque el robot no haya terminado", () => {
    delete process.env.ROBOT_HORA_CORREOS;
    expect(yaEsHoraDeLosCorreos(bogota("07:40"))).toBe(true);
    expect(yaEsHoraDeLosCorreos(bogota("09:15"))).toBe(true);
  });

  it("en pruebas se puede mover la hora (24:00 = nunca)", () => {
    process.env.ROBOT_HORA_CORREOS = "24:00";
    expect(yaEsHoraDeLosCorreos(bogota("23:59"))).toBe(false);
    process.env.ROBOT_HORA_CORREOS = "00:00";
    expect(yaEsHoraDeLosCorreos(bogota("00:00"))).toBe(true);
  });
});

describe("revisión de la tarde", () => {
  const antes = process.env.ROBOT_REINTENTAR_SIEMPRE;
  afterEach(() => {
    process.env.ROBOT_REINTENTAR_SIEMPRE = antes;
  });

  it("el corte es el mediodía de hoy en Bogotá", () => {
    expect(corteTarde(bogota("15:07")).toISOString()).toBe("2026-10-28T17:00:00.000Z");
    expect(corteTarde(bogota("23:59")).toISOString()).toBe("2026-10-28T17:00:00.000Z");
  });

  it("si arranca antes del mediodía, el corte es el momento en que arrancó (no repite en bucle)", () => {
    const ahora = bogota("09:30");
    expect(corteTarde(ahora)).toEqual(ahora);
  });

  it("reintenta fallidos hasta las 5:30 p. m.; la mañana, hasta las 7:15 a. m.", () => {
    delete process.env.ROBOT_REINTENTAR_SIEMPRE;
    expect(aunSePuedeReintentar(bogota("15:10"), "tarde")).toBe(true);
    expect(aunSePuedeReintentar(bogota("17:29"), "tarde")).toBe(true);
    expect(aunSePuedeReintentar(bogota("17:30"), "tarde")).toBe(false);
    expect(aunSePuedeReintentar(bogota("15:10"), "manana")).toBe(false);
    expect(aunSePuedeReintentar(bogota("07:14"))).toBe(true);
  });
});
