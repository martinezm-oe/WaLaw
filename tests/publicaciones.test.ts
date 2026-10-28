import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  crearConectorPublicaciones,
  despachoDeRadicado,
  leerDetalle,
  leerListado,
  mencionaRadicado,
  nombreLegible,
} from "@/lib/fuentes/publicaciones";

import { iniciarPublicacionesFalso, publicacion, type EstadoPublicacionesFalso } from "./publicaciones-falso";

const RADICADO = "05001310300820190045000"; // despacho 050013103008, año 2019, consecutivo 00450
const DESPACHO = "050013103008";
const HOY = "2026-10-28";

describe("radicado y nombres de documentos", () => {
  it("el despacho son los 12 primeros dígitos", () => {
    expect(despachoDeRadicado(RADICADO)).toBe(DESPACHO);
  });

  it("reconoce el número del proceso escrito de varias formas", () => {
    for (const nombre of [
      "2019-00450 Auto admite demanda.pdf",
      "2019-450 auto.pdf",
      "201900450 Sentencia.pdf",
      "Auto 2019 00450.pdf",
      "AUTO_2019_00450.pdf",
      "05001310300820190045000 Traslado.pdf",
      "05001-31-03-008-2019-00450-00 Auto.pdf",
    ]) {
      expect(mencionaRadicado(nombre, RADICADO), nombre).toBe(true);
    }
  });

  it("no confunde otros procesos", () => {
    for (const nombre of [
      "2019-00451 Auto.pdf",
      "2019-004501 Auto.pdf",
      "2018-00450 Auto.pdf",
      "12019-00450 Auto.pdf",
      "juzgado civil 008 medellin_23-10-2019.pdf",
    ]) {
      expect(mencionaRadicado(nombre, RADICADO), nombre).toBe(false);
    }
    // Un radicado con consecutivo 00000 no se puede buscar por nombre
    expect(mencionaRadicado("2019-0 auto.pdf", "05001310300820190000000")).toBe(false);
  });

  it("deja un nombre legible sin el número ni la extensión", () => {
    expect(nombreLegible("2019-00450 Auto Admite Demanda Verbal (1).pdf", RADICADO)).toBe("Auto admite demanda verbal");
    expect(nombreLegible("AUTO_2019_00450_REQUIERE.PDF", RADICADO)).toBe("Auto requiere");
    expect(nombreLegible("2019-00450.pdf", RADICADO)).toBe("Documento publicado");
    expect(nombreLegible("2019-00450 Auto que fija fecha de audiencia.pdf", RADICADO)).toBe("Auto que fija fecha de audiencia");
  });
});

describe("lectura de las páginas", () => {
  it("lee el listado (títulos, fechas, enlaces sin dominio) sin repetir publicaciones", () => {
    const html = `<a href="https://publicacionesprocesales.ramajudicial.gov.co:443/web/publicaciones-procesales/inicio?a=1&amp;_x_articleId=123&amp;b=2" title="Ver Notificaci&oacute;n por Estado No.118" target="_self"> x </a>
      <b>Despacho:</b>${DESPACHO} - JUZGADO <b>Fecha de Publicación:</b> <p> 2026-10-23</p>
      <a class="btn" href="https://publicacionesprocesales.ramajudicial.gov.co:443/web/publicaciones-procesales/inicio?a=1&amp;_x_articleId=123" title="Ver Notificación por Estado No.118"> Ver detalle</a>
      <a href="/web/publicaciones-procesales/inicio?_x_articleId=999" title="Ver Edicto">e</a>
      <b>Despacho:</b>110013103001 - OTRO <b>Fecha de Publicación:</b> 2026-10-22
      <small> Mostrando 2 resultados. </small>`;
    const { publicaciones, total } = leerListado(html, DESPACHO);
    expect(total).toBe(2);
    // La de otro despacho se descarta (verificación extra)
    expect(publicaciones).toHaveLength(1);
    expect(publicaciones[0]).toMatchObject({ articleId: "123", fecha: "2026-10-23", titulo: "Notificación por Estado No.118" });
    expect(publicaciones[0].ruta).toBe("/web/publicaciones-procesales/inicio?a=1&_x_articleId=123&b=2");
  });

  it("lee los documentos de una publicación", () => {
    const html = `<table><tr><td><a href="/c/document_library/get_file?uuid=63b70bd5-39e8-172c-6aea-751a0aea9de6&groupId=1" target="_blank"> 2019-00450 Auto &amp; anexos.pdf </a></td></tr>
      <tr><td><a href="/c/document_library/get_file?uuid=63b70bd5-39e8-172c-6aea-751a0aea9de6&groupId=1">repetido</a></td></tr></table>`;
    expect(leerDetalle(html)).toEqual([
      { uuid: "63b70bd5-39e8-172c-6aea-751a0aea9de6", nombre: "2019-00450 Auto & anexos.pdf", ruta: "/c/document_library/get_file?uuid=63b70bd5-39e8-172c-6aea-751a0aea9de6&groupId=1" },
    ]);
  });
});

describe("conector Publicaciones Procesales (portal falso)", () => {
  const estado: EstadoPublicacionesFalso = { despachos: {}, llamadas: [] };
  let servidor: Awaited<ReturnType<typeof iniciarPublicacionesFalso>>;
  const conector = () => crearConectorPublicaciones({ pausaMs: 0, esperaBaseMs: 10, timeoutMs: 2000 }, servidor.base);

  beforeAll(async () => {
    servidor = await iniciarPublicacionesFalso(estado);
  });
  afterAll(() => servidor.cerrar());
  beforeEach(() => {
    estado.despachos = {
      [DESPACHO]: [
        publicacion("2026-10-27", ["estado 27-10-2026.pdf", "2019-00450 Auto Fija Fecha Audiencia.pdf", "2020-00011 Auto.pdf"]),
        publicacion("2026-10-20", ["2019-00450 Auto Requiere Parte.pdf"]),
        publicacion("2026-09-01", ["2019-00450 Muy viejo.pdf"]),
      ],
    };
    estado.llamadas = [];
    estado.forzarStatus = undefined;
    estado.formato = undefined;
  });

  it("encuentra los documentos del proceso en el rango, con enlace público", async () => {
    const r = await conector().consultarRadicado(RADICADO, { dias: 15, hoy: HOY });
    expect(r.estado).toBe("ok");
    if (r.estado !== "ok") return;
    expect(r.publicaciones).toBe(2); // la de septiembre queda fuera del rango
    expect(r.hallazgos.map((h) => h.actuacion)).toEqual(["Auto fija fecha audiencia", "Auto requiere parte"]);
    expect(r.hallazgos[0].fecha).toBe("2026-10-27");
    expect(r.hallazgos[0].enlace).toMatch(/^https:\/\/publicacionesprocesales\.ramajudicial\.gov\.co\/c\/document_library\/get_file\?uuid=/);
    expect(r.hallazgos[0].hash).toMatch(/^pub:/);
    expect(r.hallazgos[0].anotacion).toContain("Publicaciones procesales");
    // 1 búsqueda + 2 detalles
    expect(r.llamadas).toBe(3);
    expect(estado.llamadas[0]).toContain(`idDespacho=${DESPACHO}`);
    expect(estado.llamadas[0]).toContain("fechaInicio=2026-10-13");
  });

  it("dos procesos del mismo despacho: una sola búsqueda (caché)", async () => {
    const c = conector();
    await c.consultarRadicado(RADICADO, { dias: 5, hoy: HOY });
    const r = await c.consultarRadicado("05001310300820200001100", { dias: 5, hoy: HOY });
    expect(r.estado === "ok" && r.hallazgos.map((h) => h.actuacion)).toEqual(["Auto"]);
    expect(estado.llamadas).toHaveLength(2); // búsqueda + 1 detalle, compartidos
  });

  it("sin publicaciones del proceso: ok y sin hallazgos", async () => {
    const r = await conector().consultarRadicado("05001310300820210099900", { dias: 5, hoy: HOY });
    expect(r).toMatchObject({ estado: "ok", hallazgos: [] });
  });

  it("varias páginas de resultados", async () => {
    estado.despachos[DESPACHO] = Array.from({ length: 60 }, (_, i) =>
      publicacion(`2026-10-${String(1 + (i % 27)).padStart(2, "0")}`, [i === 55 ? "2019-00450 Auto final.pdf" : "otro.pdf"])
    );
    const r = await conector().consultarRadicado(RADICADO, { dias: 30, hoy: HOY });
    expect(r.estado === "ok" && r.publicaciones).toBe(40); // máximo de detalles por búsqueda
    expect(estado.llamadas.filter((l) => l.includes("cur=2"))).toHaveLength(1);
  });

  it("portal caído: error claro, sin inventar nada, y no se queda en caché", async () => {
    estado.forzarStatus = 502;
    const c = conector();
    const r = await c.consultarRadicado(RADICADO, { dias: 5, hoy: HOY });
    expect(r).toMatchObject({ estado: "error", error: "Publicaciones Procesales respondió con error (HTTP 502)." });
    expect(estado.llamadas).toHaveLength(1); // sin reintentos: el robot vuelve en la siguiente revisión
    estado.forzarStatus = undefined;
    const r2 = await c.consultarRadicado(RADICADO, { dias: 5, hoy: HOY });
    expect(r2.estado).toBe("ok");
  });

  it("no pasa del límite de tiempo: si no alcanza, no pregunta y lo dice", async () => {
    const r = await conector().consultarRadicado(RADICADO, { dias: 5, hoy: HOY, limite: Date.now() + 500 });
    expect(r).toMatchObject({ estado: "error", sinTiempo: true, llamadas: 0 });
    expect(estado.llamadas).toHaveLength(0);
  });

  it("si el portal cambia de formato, lo dice (no responde 'sin novedades')", async () => {
    estado.formato = "cambiado";
    const r = await conector().consultarRadicado(RADICADO, { dias: 5, hoy: HOY });
    expect(r).toMatchObject({ estado: "error", error: "La página de Publicaciones Procesales cambió de formato." });
  });
});
