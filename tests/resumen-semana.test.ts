import { describe, expect, it } from "vitest";

import { type ProcesoSemana, resumirSemana } from "@/lib/resumen-semana";

const proceso = (id: string, p: Partial<ProcesoSemana> = {}): ProcesoSemana => ({
  id,
  alias: id,
  radicado: "11001310300320260000100",
  despacho: null,
  responsable_id: null,
  estado_consulta: "ok",
  fecha_ultima_actuacion: "2026-10-27",
  ...p,
});

describe("resumirSemana", () => {
  const procesos = [
    proceso("a", { responsable_id: "ana" }),
    proceso("b", { responsable_id: "carla" }),
    proceso("c", { responsable_id: "carla", fecha_ultima_actuacion: "2026-08-01" }),
    proceso("d", { estado_consulta: "error", fecha_ultima_actuacion: "2026-07-01" }),
  ];
  const usuarios = [
    { id: "ana", nombre: "Ana" },
    { id: "carla", nombre: "Carla" },
  ];
  const nuevas = new Map([
    ["a", 1],
    ["b", 3],
  ]);

  it("separa lo mío de lo del bufete y ordena por número de actuaciones", () => {
    const r = resumirSemana({ procesos, nuevasPorProceso: nuevas, usuarios, yo: "carla", hace30: "2026-09-28", consultas: 10, consultasOk: 8 });
    expect(r.vigilados).toBe(4);
    expect(r.totalNuevas).toBe(4);
    expect(r.conMovimiento.map((m) => m.proceso.id)).toEqual(["b", "a"]);
    expect(r.mios.map((m) => m.proceso.id)).toEqual(["b"]);
    expect(r.misNuevas).toBe(3);
    expect(r.minutosGanados).toBe(24);
  });

  it("quietos del más antiguo al más reciente, no consultados, sin responsable y movimiento por abogado", () => {
    const r = resumirSemana({ procesos, nuevasPorProceso: nuevas, usuarios, yo: "ana", hace30: "2026-09-28" });
    expect(r.quietos.map((p) => p.id)).toEqual(["d", "c"]);
    expect(r.noConsultados.map((p) => p.id)).toEqual(["d"]);
    expect(r.sinResponsable.map((p) => p.id)).toEqual(["d"]);
    expect(r.porAbogado.map((x) => [x.usuario.nombre, x.procesos])).toEqual([
      ["Ana", 1],
      ["Carla", 1],
    ]);
    expect(r.consultas).toBe(0);
    expect(r.minutosGanados).toBe(0);
  });
});
