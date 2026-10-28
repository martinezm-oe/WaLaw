import { describe, expect, it } from "vitest";

import { leerRadicadosPegados } from "@/lib/pegar-radicados";

const A = "05001310300820190045000";
const B = "11001310300120200012300";
const C = "76001400300520210033400";

describe("leerRadicadosPegados", () => {
  it("acepta uno por línea, con comas, punto y coma o tabuladores", () => {
    const r = leerRadicadosPegados(`${A}\n${B}, ${C}`);
    expect(r.validos).toEqual([A, B, C]);
    expect(r.invalidos).toEqual([]);
    expect(leerRadicadosPegados(`${A};${B}\t${C}`).validos).toEqual([A, B, C]);
  });

  it("acepta varios en una línea separados por espacio", () => {
    expect(leerRadicadosPegados(`${A} ${B}   ${C}`).validos).toEqual([A, B, C]);
  });

  it("acepta radicados con guiones, puntos o espacios internos", () => {
    const r = leerRadicadosPegados("05001-31-03-008-2019-00450-00\n11001 31 03 001 2020 00123 00\n76001.40.03.005.2021.00334.00");
    expect(r.validos).toEqual([A, B, C]);
  });

  it("quita los repetidos y los informa una vez", () => {
    const r = leerRadicadosPegados(`${A}\n${B}\n05001-31-03-008-2019-00450-00\n${A}`);
    expect(r.validos).toEqual([A, B]);
    expect(r.repetidos).toEqual([A]);
  });

  it("informa los inválidos con el motivo e ignora palabras sin números", () => {
    const r = leerRadicadosPegados(`Radicado\n${A}\n123\n0500131030082019004500A\n1,10013E+22`);
    expect(r.validos).toEqual([A]);
    expect(r.invalidos.map((i) => i.valor)).toEqual(["123", "0500131030082019004500A", "1", "10013E+22"]);
    expect(r.invalidos[0].motivo).toBe("Tiene 3 dígitos; un radicado tiene 23.");
    expect(r.invalidos[1].motivo).toMatch(/letras/);
  });

  it("detecta la notación científica de Excel", () => {
    const r = leerRadicadosPegados("1.10013E+22");
    expect(r.validos).toEqual([]);
    expect(r.invalidos[0].motivo).toMatch(/Excel/);
  });

  it("respeta el máximo y cuenta los que sobran", () => {
    const muchos = Array.from({ length: 7 }, (_, i) => `0500131030082019004500${i}`).join("\n");
    const r = leerRadicadosPegados(muchos, 5);
    expect(r.validos).toHaveLength(5);
    expect(r.excedentes).toBe(2);
  });

  it("texto vacío no devuelve nada", () => {
    expect(leerRadicadosPegados("  \n , ")).toEqual({ validos: [], repetidos: [], invalidos: [], excedentes: 0 });
  });
});
