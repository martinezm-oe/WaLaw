import { afterEach, describe, expect, it } from "vitest";

import { esDueno, sumarMeses } from "@/lib/dueno";

describe("sumarMeses", () => {
  it("suma meses normales y cruza el año", () => {
    expect(sumarMeses("2026-10-27", 1)).toBe("2026-11-27");
    expect(sumarMeses("2026-10-27", 3)).toBe("2027-01-27");
    expect(sumarMeses("2026-10-27", 12)).toBe("2027-10-27");
  });
  it("si el día no existe en el mes destino usa el último día", () => {
    expect(sumarMeses("2027-01-31", 1)).toBe("2027-02-28");
    expect(sumarMeses("2028-01-31", 1)).toBe("2028-02-29");
    expect(sumarMeses("2026-08-31", 1)).toBe("2026-09-30");
  });
});

describe("esDueno", () => {
  const antes = process.env.CORREOS_DUENOS;
  afterEach(() => {
    process.env.CORREOS_DUENOS = antes;
  });
  it("sin la variable nadie es dueño", () => {
    delete process.env.CORREOS_DUENOS;
    expect(esDueno("cualquiera@correo.co")).toBe(false);
  });
  it("reconoce correos de la lista sin importar mayúsculas ni espacios", () => {
    process.env.CORREOS_DUENOS = " Dueno@Walaw.co , otra@walaw.co";
    expect(esDueno("dueno@walaw.co")).toBe(true);
    expect(esDueno("OTRA@walaw.co ")).toBe(true);
    expect(esDueno("intruso@walaw.co")).toBe(false);
    expect(esDueno(null)).toBe(false);
  });
});
