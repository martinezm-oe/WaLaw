import { describe, expect, it } from "vitest";

import { construirCorreoFinPrueba, diasParaFinDePrueba, planSugerido } from "@/lib/correos/fin-prueba";

const ahora = new Date("2026-10-28T09:00:00Z"); // 4:00 a. m. en Bogotá

describe("diasParaFinDePrueba (días calendario de Colombia)", () => {
  it("cuenta días aunque la prueba termine a otra hora", () => {
    expect(diasParaFinDePrueba("2026-10-31T20:00:00Z", ahora)).toBe(3);
    expect(diasParaFinDePrueba("2026-10-28T22:00:00Z", ahora)).toBe(0); // termina hoy a las 5 p. m.
    expect(diasParaFinDePrueba("2026-10-27T15:00:00Z", ahora)).toBe(-1); // terminó ayer
  });
  it("usa la fecha de Colombia, no la de UTC", () => {
    // 29-oct 02:00 UTC = 28-oct 9:00 p. m. en Bogotá → termina hoy
    expect(diasParaFinDePrueba("2026-10-29T02:00:00Z", ahora)).toBe(0);
  });
});

describe("planSugerido", () => {
  it("el plan más pequeño donde caben los procesos", () => {
    expect(planSugerido(0).id).toBe("basico");
    expect(planSugerido(100).id).toBe("basico");
    expect(planSugerido(101).id).toBe("profesional");
    expect(planSugerido(5000).id).toBe("firma");
  });
});

describe("construirCorreoFinPrueba", () => {
  const base = { nombre: "Ana Pérez", email: "ana@x.co", bufete: "Pérez & Cía", procesos: 120, nuevas: 7 };
  it("3 días antes: avisa, resume la prueba y sugiere el plan que le sirve", () => {
    const c = construirCorreoFinPrueba({ ...base, dias: 3 }, "https://w.co");
    expect(c.asunto).toBe("Tu prueba de Walaw termina en 3 días");
    expect(c.html).toContain("120 procesos");
    expect(c.html).toContain("7 actuaciones nuevas");
    expect(c.html).toContain("Profesional");
    expect(c.html).toContain("https://w.co/planes");
  });
  it("el día después: deja claro que ya no se vigila", () => {
    const c = construirCorreoFinPrueba({ ...base, dias: -1 }, "https://w.co");
    expect(c.asunto).toMatch(/ya no se están vigilando/);
    expect(c.html).toContain("Walaw ya no está consultando tus procesos");
  });
  it("escapa el nombre del bufete", () => {
    const c = construirCorreoFinPrueba({ ...base, bufete: "<b>X</b>", dias: 0 }, "https://w.co");
    expect(c.html).not.toContain("<b>X</b>");
  });
});
