import { describe, expect, it } from "vitest";

import { type FilaEjecucion, resumirRobot } from "@/lib/estado-robot";

const fila = (p: Partial<FilaEjecucion>): FilaEjecucion => ({
  dia: "2026-10-28",
  eslabon: 0,
  inicio: "2026-10-28T09:01:00Z",
  fin: null,
  procesados: 0,
  nuevas: 0,
  errores: 0,
  nota: null,
  ...p,
});

describe("resumirRobot", () => {
  it("un día completo suma los eslabones y toma los correos del cierre", () => {
    const [hoy] = resumirRobot(
      [
        fila({ eslabon: 0, procesados: 40, nuevas: 3, errores: 1 }),
        fila({ eslabon: 1, inicio: "2026-10-28T09:02:00Z", procesados: 10, errores: 2 }),
        fila({ eslabon: -1, nota: "dia_cerrado", fin: "2026-10-28T09:05:00Z", procesados: 4, nuevas: 3 }),
      ],
      "2026-10-28",
      8
    );
    expect(hoy).toMatchObject({ estado: "completo", consultas: 50, errores: 3, nuevas: 3, correos: 4, errorCorreo: false });
    expect(hoy.inicio).toBe("2026-10-28T09:01:00Z");
  });

  it("si un día pasado no tiene registros, el robot no corrió", () => {
    const dias = resumirRobot([], "2026-10-28", 8, 3);
    expect(dias.map((d) => [d.dia, d.estado])).toEqual([
      ["2026-10-28", "no_corrio"],
      ["2026-10-27", "no_corrio"],
      ["2026-10-26", "no_corrio"],
    ]);
  });

  it("hoy antes de las 5 a. m. sin registros es normal (pendiente)", () => {
    expect(resumirRobot([], "2026-10-28", 3, 1)[0].estado).toBe("pendiente");
  });

  it("un día pasado con eslabones pero sin cierre quedó sin cerrar (sin correos)", () => {
    const [, ayer] = resumirRobot([fila({ dia: "2026-10-27", procesados: 5 })], "2026-10-28", 8, 2);
    expect(ayer.estado).toBe("sin_cerrar");
  });

  it("marca error de correo cuando el cierre lo registró", () => {
    const [hoy] = resumirRobot([fila({ eslabon: -1, nota: "dia_cerrado", errores: 1 })], "2026-10-28", 8, 1);
    expect(hoy.errorCorreo).toBe(true);
  });
});
