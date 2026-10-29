import { describe, expect, it } from "vitest";

import { resumenPartes, separarPartes } from "../src/lib/formato";

describe("partes del proceso", () => {
  it("separa rol y nombre como los entrega la Rama", () => {
    expect(separarPartes("Demandante/accionante: MARÍA LÓPEZ | Demandado/indiciado/causante: CONSTRUCTORA ANDINA S.A.S.")).toEqual([
      { rol: "Demandante", nombre: "MARÍA LÓPEZ" },
      { rol: "Demandado", nombre: "CONSTRUCTORA ANDINA S.A.S." },
    ]);
  });

  it("resume en 'A contra B'", () => {
    expect(resumenPartes("Demandante: MARÍA LÓPEZ | Demandado: CONSTRUCTORA ANDINA S.A.S.")).toBe("MARÍA LÓPEZ contra CONSTRUCTORA ANDINA S.A.S.");
  });

  it("cuenta las partes adicionales", () => {
    expect(resumenPartes("Demandante: A | Demandado: B | Demandado: C | Tercero: D")).toBe("A contra B y 2 más");
  });

  it("una sola parte o sin rol", () => {
    expect(resumenPartes("JUAN PÉREZ")).toBe("JUAN PÉREZ");
  });

  it("vacío o sin partes", () => {
    expect(resumenPartes(null)).toBe("");
    expect(resumenPartes("")).toBe("");
    expect(resumenPartes("Demandante: | Demandado:  ")).toBe("");
  });
});
