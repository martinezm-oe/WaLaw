import { describe, expect, it } from "vitest";

import { agruparPorDia, diaLegible, horaLegible, inicioDesdeFormulario, partesBogota } from "@/lib/agenda";
import { crearCalendario } from "@/lib/calendario";

describe("agenda", () => {
  it("convierte fecha y hora de Colombia a UTC y de vuelta", () => {
    const iso = inicioDesdeFormulario("2026-12-20", "21:30");
    expect(iso).toBe("2026-12-21T02:30:00.000Z");
    expect(partesBogota(iso!)).toEqual({ fecha: "2026-12-20", hora: "21:30" });
    expect(horaLegible(iso!)).toBe("9:30 p. m.");
    expect(horaLegible(inicioDesdeFormulario("2026-12-20", "00:05")!)).toBe("12:05 a. m.");
  });

  it("rechaza fechas inválidas", () => {
    expect(inicioDesdeFormulario("2026-02-31", "09:00")).toBeNull();
    expect(inicioDesdeFormulario("20-12-2026", "09:00")).toBeNull();
    expect(inicioDesdeFormulario("2026-12-20", null)).toBe("2026-12-20T05:00:00.000Z");
  });

  it("nombra los días", () => {
    expect(diaLegible("2026-12-16", "2026-12-16")).toBe("Hoy");
    expect(diaLegible("2026-12-17", "2026-12-16")).toBe("Mañana");
    expect(diaLegible("2026-12-21", "2026-12-16")).toBe("Lunes, 21 de diciembre");
    expect(diaLegible("2027-01-04", "2026-12-16")).toContain("2027");
  });

  it("agrupa por día de Colombia (las 9 p. m. siguen siendo el mismo día)", () => {
    const g = agruparPorDia([
      { inicio: inicioDesdeFormulario("2026-12-20", "08:00")! },
      { inicio: inicioDesdeFormulario("2026-12-20", "21:00")! },
      { inicio: inicioDesdeFormulario("2026-12-21", "08:00")! },
    ]);
    expect(g.map((x) => [x.fecha, x.eventos.length])).toEqual([
      ["2026-12-20", 2],
      ["2026-12-21", 1],
    ]);
  });

  it("calendario con hora, lugar y punto y coma escapado", () => {
    const ics = crearCalendario(
      [{ uid: "e1", fin: "2026-12-20", inicio: "2026-12-20T14:00:00.000Z", duracionMin: 90, titulo: "Audiencia; inicial", descripcion: "x", url: "https://w", lugar: "Sala 3" }],
      new Date("2026-12-16T00:00:00Z"),
      "Walaw · Agenda"
    );
    expect(ics).toContain("DTSTART:20261220T140000Z");
    expect(ics).toContain("DTEND:20261220T153000Z");
    expect(ics).toContain("SUMMARY:Audiencia\\; inicial");
    expect(ics).toContain("LOCATION:Sala 3");
    expect(ics).toContain("TRIGGER:-P1D");
  });
});
