import { describe, expect, it } from "vitest";

import { armarMonitor, MINUTOS_POR_CONSULTA, tiempoLegible } from "@/lib/monitor-consultas";

describe("armarMonitor", () => {
  it("arma los 30 días (del más antiguo a hoy) aunque no haya consultas", () => {
    const m = armarMonitor([], "2026-10-28");
    expect(m.dias).toHaveLength(30);
    expect(m.dias[0].dia).toBe("2026-09-29");
    expect(m.dias.at(-1)?.dia).toBe("2026-10-28");
    expect(m.totales).toEqual({ consultas: 0, ok: 0, noEncontrado: 0, error: 0, exito: 0, minutosAhorrados: 0 });
  });

  it("suma por día, resultado y fuente; el tiempo ahorrado cuenta solo las consultas con datos", () => {
    const m = armarMonitor(
      [
        { dia: "2026-10-27", fuente: "cpnu", resultado: "ok", total: 38, duracion_ms: 76_000 },
        { dia: "2026-10-27", fuente: "cpnu", resultado: "error", total: 2, duracion_ms: 4_000 },
        { dia: "2026-10-28", fuente: "cpnu", resultado: "ok", total: 39, duracion_ms: 78_000 },
        { dia: "2026-10-28", fuente: "cpnu", resultado: "no_encontrado", total: 1, duracion_ms: 2_000 },
        { dia: "2026-08-01", fuente: "cpnu", resultado: "ok", total: 500, duracion_ms: 0 }, // fuera del periodo
      ],
      "2026-10-28"
    );
    expect(m.dias.at(-2)).toEqual({ dia: "2026-10-27", ok: 38, noEncontrado: 0, error: 2 });
    expect(m.dias.at(-1)).toEqual({ dia: "2026-10-28", ok: 39, noEncontrado: 1, error: 0 });
    expect(m.totales).toEqual({ consultas: 80, ok: 77, noEncontrado: 1, error: 2, exito: 96.3, minutosAhorrados: 77 * MINUTOS_POR_CONSULTA });
    expect(m.porFuente).toEqual([{ fuente: "cpnu", consultas: 80, ok: 77, error: 2, exito: 96.3, promedioSeg: 2 }]);
  });
});

describe("tiempoLegible", () => {
  it("muestra horas y minutos en palabras cortas", () => {
    expect(tiempoLegible(0)).toBe("0 min");
    expect(tiempoLegible(45)).toBe("45 min");
    expect(tiempoLegible(120)).toBe("2 h");
    expect(tiempoLegible(231)).toBe("3 h 51 min");
  });
});
