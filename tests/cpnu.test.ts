import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { crearConectorCpnu, limpiar, MENSAJE_LENTA } from "@/lib/fuentes/cpnu";
import { asignarHashes } from "@/lib/fuentes/hash";
import { normalizarRadicado } from "@/lib/fuentes";

import { actuacionesDeEjemplo, iniciarCpnuFalso, type EstadoFalso } from "./cpnu-falso";

const RADICADO = "05001310300820190045000";
const estado: EstadoFalso = { procesos: {}, llamadas: [] };
let servidor: Awaited<ReturnType<typeof iniciarCpnuFalso>>;
const conector = () => crearConectorCpnu({ pausaMs: 0, esperaBaseMs: 10, timeoutMs: 2000 }, servidor.base);

beforeAll(async () => {
  servidor = await iniciarCpnuFalso(estado);
});
afterAll(() => servidor.cerrar());
beforeEach(() => {
  estado.procesos = {
    [RADICADO]: { idProceso: 105045811, despacho: "JUZGADO 008 CIVIL DEL CIRCUITO DE MEDELLÍN", actuaciones: actuacionesDeEjemplo(95) },
  };
  estado.llamadas = [];
  estado.forzarStatus = undefined;
  estado.fallosRestantes = undefined;
  estado.formato = undefined;
  estado.demoraMs = undefined;
});

describe("conector CPNU", () => {
  it("carga completa: datos limpios y todas las actuaciones (3 páginas)", async () => {
    const r = await conector().consultarProceso(RADICADO, { completa: true });
    expect(r.estado).toBe("ok");
    if (r.estado !== "ok") return;
    expect(r.datos.despacho).toBe("JUZGADO 008 CIVIL DEL CIRCUITO DE MEDELLÍN");
    expect(r.datos.clase).toBe("PROCESOS VERBALES");
    expect(r.datos.partes).not.toMatch(/[\r\n\t]/);
    expect(r.datos.fechaUltimaActuacion).toBe("2026-07-22");
    expect(r.actuaciones).toHaveLength(95);
    expect(r.actuaciones[0].fecha).toBe("2026-07-22");
    expect(new Set(r.actuaciones.map((a) => a.hash)).size).toBe(95);
    // 1 búsqueda + detalle + 3 páginas
    expect(r.llamadas).toBe(5);
  });

  it("consulta diaria: solo la primera página", async () => {
    const r = await conector().consultarProceso(RADICADO, { fechaUltimaConocida: "2026-01-01" });
    expect(r.estado === "ok" && r.actuaciones.length).toBe(40);
    expect(estado.llamadas.filter((l) => l.includes("Actuaciones"))).toHaveLength(1);
  });

  it("sin cambios de fecha: no pide el detalle, pero SÍ la página 1 de actuaciones", async () => {
    const r = await conector().consultarProceso(RADICADO, { fechaUltimaConocida: "2026-07-22" });
    expect(r.estado).toBe("ok");
    expect(r.llamadas).toBe(2);
    expect(estado.llamadas.some((l) => l.includes("Detalle"))).toBe(false);
  });

  it("detecta una actuación registrada hoy con fecha de días atrás", async () => {
    // El juzgado registra una actuación con fecha anterior a la última conocida
    estado.procesos[RADICADO].actuaciones.splice(2, 0, {
      fechaActuacion: "2026-07-20",
      actuacion: "Auto Requiere",
      anotacion: "registrada tarde",
      fechaRegistro: "2026-07-25",
    });
    const r = await conector().consultarProceso(RADICADO, { fechaUltimaConocida: "2026-07-22" });
    expect(r.estado === "ok" && r.actuaciones.some((a) => a.actuacion === "Auto Requiere")).toBe(true);
  });

  it("las huellas no cambian cuando llegan actuaciones nuevas", async () => {
    const antes = await conector().consultarProceso(RADICADO, { completa: true });
    estado.procesos[RADICADO].actuaciones.unshift({ fechaActuacion: "2026-07-25", actuacion: "Auto Admite", anotacion: "nueva" });
    const despues = await conector().consultarProceso(RADICADO, { completa: true });
    if (antes.estado !== "ok" || despues.estado !== "ok") throw new Error("debería ser ok");
    const hashesAntes = new Set(antes.actuaciones.map((a) => a.hash));
    const nuevas = despues.actuaciones.filter((a) => !hashesAntes.has(a.hash));
    expect(nuevas).toHaveLength(1);
    expect(nuevas[0].actuacion).toBe("Auto Admite");
  });

  it("radicado que no existe → no_encontrado (200 vacío y 404)", async () => {
    expect((await conector().consultarProceso("11001310300120990000100")).estado).toBe("no_encontrado");
    expect((await conector().consultarProceso("0".repeat(23))).estado).toBe("no_encontrado");
  });

  it("Rama caída (502): reintenta 3 veces y devuelve error, sin inventar datos", async () => {
    estado.forzarStatus = 502;
    const r = await conector().consultarProceso(RADICADO);
    expect(r.estado).toBe("error");
    expect(r.llamadas).toBe(3);
    expect(r.estado === "error" && r.error).toMatch(/502/);
  });

  it("se recupera si la Rama falla una vez y luego responde", async () => {
    estado.forzarStatus = 503;
    estado.fallosRestantes = 1;
    const r = await conector().consultarProceso(RADICADO, { completa: true });
    expect(r.estado).toBe("ok");
  });

  it("proceso privado: no pide detalle ni actuaciones", async () => {
    estado.procesos[RADICADO].esPrivado = true;
    const r = await conector().consultarProceso(RADICADO, { completa: true });
    expect(r.estado === "ok" && r.datos.esPrivado).toBe(true);
    expect(r.estado === "ok" && r.actuaciones).toEqual([]);
    expect(r.llamadas).toBe(1);
  });

  it("no se queda colgado si la fuente no responde", async () => {
    const lento = crearConectorCpnu({ timeoutMs: 200, reintentos: 0 }, "http://10.255.255.1:9");
    const r = await lento.consultarProceso(RADICADO);
    expect(r.estado).toBe("error");
  });
});

describe("utilidades", () => {
  it("normaliza radicados con espacios o guiones", () => {
    expect(normalizarRadicado("05001-31-03-008-2019-00450-00")).toBe(RADICADO);
    expect(normalizarRadicado(" 05001 31 03 008 2019 00450 00 ")).toBe(RADICADO);
    expect(normalizarRadicado("2019-00450")).toBeNull();
  });

  it("limpia textos con saltos de línea y espacios", () => {
    expect(limpiar("  URBACON LTDA \r\n\t\t (Emplazado) ")).toBe("URBACON LTDA (Emplazado)");
    expect(limpiar("   ")).toBeNull();
  });

  it("dos actuaciones idénticas el mismo día tienen huellas distintas", () => {
    const a = { fecha: "2026-07-21", actuacion: "Memorial", anotacion: "x", fechaRegistro: "2026-07-21" };
    const [h1, h2] = asignarHashes("cpnu", [a, { ...a }]);
    expect(h1.hash).not.toBe(h2.hash);
  });

  it("proceso nuevo sin actuaciones (la Rama responde 404): queda consultado, con 0 actuaciones", async () => {
    estado.procesos[RADICADO] = { idProceso: 3274175181, despacho: "JUZGADO 056 CIVIL DEL CIRCUITO DE BOGOTÁ", actuaciones: [] };
    for (const completa of [true, false]) {
      const r = await conector().consultarProceso(RADICADO, { completa });
      expect(r.estado).toBe("ok");
      if (r.estado !== "ok") return;
      expect(r.actuaciones).toEqual([]);
      expect(r.datos.despacho).toBe("JUZGADO 056 CIVIL DEL CIRCUITO DE BOGOTÁ");
    }
  });

  it("historial larguísimo: carga las 600 más recientes y avisa que está incompleto", async () => {
    estado.procesos[RADICADO].actuaciones = actuacionesDeEjemplo(650);
    const r = await conector().consultarProceso(RADICADO, { completa: true });
    expect(r.estado === "ok" && r.actuaciones.length).toBe(600);
    expect(r.estado === "ok" && r.historialIncompleto).toBe(true);
  });

  it("historial normal: no se marca como incompleto", async () => {
    const r = await conector().consultarProceso(RADICADO, { completa: true });
    expect(r.estado === "ok" && r.historialIncompleto).toBe(false);
  });

  describe("si la Rama cambia el formato, no se finge que todo está bien", () => {
    for (const formato of ["busqueda-renombrada", "actuaciones-renombradas", "campos-renombrados", "lista-vacia"] as const) {
      it(`${formato}: queda como error con un motivo claro`, async () => {
        estado.formato = formato;
        const r = await conector().consultarProceso(RADICADO, { completa: true });
        expect(r.estado).toBe("error");
        if (r.estado === "error") expect(r.error).toMatch(/^La Rama Judicial cambió el formato de su respuesta/);
      });
    }

    it("una actuación suelta sin fecha no tumba el proceso", async () => {
      estado.procesos[RADICADO].actuaciones[3] = { ...estado.procesos[RADICADO].actuaciones[3], fechaActuacion: "" };
      const r = await conector().consultarProceso(RADICADO, { completa: true });
      expect(r.estado).toBe("ok");
    });
  });

  describe("tope de tiempo (Vercel corta a los 60 s)", () => {
    it("con la Rama lenta, se corta antes del límite y queda como no consultado con un mensaje claro", async () => {
      estado.demoraMs = 400;
      const inicio = Date.now();
      // Carga completa = búsqueda + detalle + 3 páginas ≈ 2 s; el límite es 900 ms
      const r = await conector().consultarProceso(RADICADO, { completa: true, limite: inicio + 900 });
      const tardo = Date.now() - inicio;
      expect(r.estado).toBe("error");
      expect(r.estado === "error" && r.error).toBe(MENSAJE_LENTA);
      expect(tardo).toBeLessThan(1_200);
    });

    it("si el límite ya pasó, ni siquiera llama a la Rama", async () => {
      const r = await conector().consultarProceso(RADICADO, { completa: true, limite: Date.now() - 1 });
      expect(r.estado === "error" && r.error).toBe(MENSAJE_LENTA);
      expect(estado.llamadas).toHaveLength(0);
    });

    it("una llamada que se queda colgada se corta en el límite y no se reintenta", async () => {
      estado.demoraMs = 5_000;
      const inicio = Date.now();
      const r = await conector().consultarProceso(RADICADO, { limite: inicio + 1_500 });
      expect(r.estado === "error" && r.error).toBe(MENSAJE_LENTA);
      expect(Date.now() - inicio).toBeLessThan(2_000);
      expect(estado.llamadas).toHaveLength(1);
    });

    it("con tiempo suficiente, la consulta lenta termina bien", async () => {
      estado.demoraMs = 50;
      const r = await conector().consultarProceso(RADICADO, { completa: true, limite: Date.now() + 10_000 });
      expect(r.estado).toBe("ok");
      expect(r.estado === "ok" && r.actuaciones).toHaveLength(95);
    });
  });
});
