import { describe, expect, it } from "vitest";

import { advertenciaRevision, mensajeParaCliente } from "@/lib/compartir";

const proceso = {
  radicado: "11001310300120200012300",
  despacho: "JUZGADO 001 CIVIL DEL CIRCUITO DE BOGOTÁ",
  partes: "Demandante/accionante: BANCO ANDINO S.A. | Demandado/indiciado/causante: COMERCIALIZADORA DEL NORTE",
};
const acts = [
  { fecha: "2026-10-28", actuacion: "Auto que libra mandamiento de pago", anotacion: "Se libra mandamiento" },
  { fecha: "2026-10-20", actuacion: "Fijación estado", anotacion: null },
  { fecha: "2026-10-19", actuacion: "Auto decide", anotacion: "x".repeat(400) },
  { fecha: "2026-10-01", actuacion: "Radicación", anotacion: null },
];

describe("mensajeParaCliente", () => {
  const m = mensajeParaCliente(proceso, acts, "2026-10-29T12:00:00Z");

  it("presenta el proceso por sus partes, radicado y despacho", () => {
    expect(m).toContain("*BANCO ANDINO S.A. contra COMERCIALIZADORA DEL NORTE*");
    expect(m).toContain("Radicado: 11001-31-03-001-2020-00123-00");
    expect(m).toContain("Juzgado 001 Civil del Circuito de Bogotá");
  });

  it("incluye solo las 3 últimas actuaciones, con anotaciones largas recortadas", () => {
    expect(m).toContain("Auto que libra mandamiento de pago. Se libra mandamiento");
    expect(m).not.toContain("Radicación");
    expect(m).toContain("…");
    expect(m.length).toBeLessThan(1000);
  });

  it("dice de dónde sale la información y cuándo se revisó", () => {
    expect(m).toMatch(/Consulta de Procesos de la Rama Judicial, revisada el .*2026/);
  });

  it("sin actuaciones lo dice, y no deja renglones vacíos repetidos", () => {
    const vacio = mensajeParaCliente({ ...proceso, partes: null, despacho: null }, [], null);
    expect(vacio).toContain("no ha registrado actuaciones");
    expect(vacio).not.toMatch(/\n\n\n/);
  });

  it("si la última revisión falló, no dice 'revisada el' (no presenta datos viejos como de hoy)", () => {
    const conError = mensajeParaCliente({ ...proceso, estado_consulta: "error" }, acts, "2026-10-29T12:00:00Z");
    expect(conError).not.toContain("revisada el");
    expect(conError).toContain("(Según la Consulta de Procesos de la Rama Judicial.)");
    expect(mensajeParaCliente({ ...proceso, estado_consulta: "ok" }, acts, "2026-10-29T12:00:00Z")).toContain("revisada el");
  });
});

describe("advertenciaRevision", () => {
  it("nada si el proceso está al día", () => {
    expect(advertenciaRevision("ok", "2026-10-29T12:00:00Z")).toBeNull();
  });
  it("avisa cuando la Rama no respondió, con fecha y año", () => {
    const a = advertenciaRevision("error", "2026-10-29T12:00:00Z");
    expect(a).toContain("no se pudo completar");
    expect(a).toContain("2026");
    expect(a).toContain("pueden no estar al día");
  });
  it("avisa cuando no se encontró o aún no se consulta", () => {
    expect(advertenciaRevision("no_encontrado", "2026-10-29T12:00:00Z")).toContain("no encontró");
    expect(advertenciaRevision("pendiente", null)).toContain("aún no se ha consultado");
  });
});
