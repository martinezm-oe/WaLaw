import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { consultarDocumentosActuacion } from "@/lib/fuentes/cpnu-documentos";

import { iniciarCpnuFalso, type EstadoFalso } from "./cpnu-falso";

const estado: EstadoFalso = { procesos: {}, llamadas: [] };
let servidor: Awaited<ReturnType<typeof iniciarCpnuFalso>>;
const consultar = (id: number) => consultarDocumentosActuacion(id, { pausaMs: 0, esperaBaseMs: 10, timeoutMs: 2000 }, servidor.base);

beforeAll(async () => {
  servidor = await iniciarCpnuFalso(estado);
});
afterAll(() => servidor.cerrar());
beforeEach(() => {
  estado.llamadas = [];
  estado.documentos = undefined;
  estado.forzarStatus = undefined;
  estado.fallosRestantes = undefined;
});

describe("documentos de una actuación (CPNU)", () => {
  it("trae la lista con nombre, tipo, fecha y enlace oficial de descarga", async () => {
    const r = await consultar(3938637631);
    expect(r.estado).toBe("ok");
    if (r.estado !== "ok") return;
    expect(r.documentos).toHaveLength(2);
    expect(r.documentos[0]).toMatchObject({
      id: 39386376311,
      nombre: "01AUTO.pdf",
      url: `${servidor.base}/Descarga/Documento/39386376311`,
    });
    // El texto exacto del mes depende del sistema ("21 jul 2026" o "21 de jul de 2026")
    expect(r.documentos[0].descripcion).toMatch(/^PDF · cargado el 21 (de )?jul/);
    // Guiones bajos como espacios; el "tamaño" poco confiable de la Rama no se muestra
    expect(r.documentos[1].nombre).toBe("02OFICIO PRUEBA.pdf");
    expect(r.documentos.some((d) => d.descripcion?.includes("KB"))).toBe(false);
    expect(estado.llamadas).toEqual(["/Proceso/DocumentosActuacion/3938637631"]);
  });

  it("actuación sin documentos públicos: lista vacía", async () => {
    estado.documentos = { 5: [] };
    const r = await consultar(5);
    expect(r).toEqual({ estado: "ok", documentos: [] });
  });

  it("la Rama caída: error claro, sin inventar documentos", async () => {
    estado.forzarStatus = 502;
    const r = await consultar(5);
    expect(r.estado).toBe("error");
    expect(r.estado === "error" && r.error).toMatch(/no respondió/);
    // Un reintento como máximo (el abogado está esperando)
    expect(estado.llamadas).toHaveLength(2);
  });

  it("se recupera si la Rama falla solo una vez", async () => {
    estado.forzarStatus = 503;
    estado.fallosRestantes = 1;
    const r = await consultar(7);
    expect(r.estado === "ok" && r.documentos.length).toBe(2);
  });
});
