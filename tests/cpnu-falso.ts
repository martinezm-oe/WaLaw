/**
 * Servidor CPNU FALSO para pruebas: imita la estructura real de las respuestas
 * (verificada el 26-oct-2026, ver docs/fuentes/cpnu.md) con datos de ejemplo.
 * Así las pruebas nunca dependen de que la Rama Judicial esté arriba.
 */
import http from "node:http";
import type { AddressInfo } from "node:net";

export type ActuacionFalsa = {
  fechaActuacion: string;
  actuacion: string;
  anotacion?: string;
  fechaRegistro?: string;
  conDocumentos?: boolean;
};

export type EstadoFalso = {
  /** radicado → datos del proceso */
  procesos: Record<
    string,
    {
      idProceso: number;
      despacho: string;
      esPrivado?: boolean;
      actuaciones: ActuacionFalsa[]; // de la más nueva a la más vieja
    }
  >;
  /** Si se define, todas las respuestas devuelven este código (ej. 502) */
  forzarStatus?: number;
  /** Cuántas veces responder con forzarStatus antes de recuperarse */
  fallosRestantes?: number;
  /** Simula que la Rama cambió el formato de sus respuestas */
  formato?: "busqueda-renombrada" | "actuaciones-renombradas" | "campos-renombrados" | "lista-vacia";
  /** Documentos por idRegActuacion. Si no se define, cada actuación tiene 2 documentos de ejemplo. */
  documentos?: Record<number, { nombre: string }[]>;
  /** Simula una Rama lenta: cada respuesta tarda estos milisegundos */
  demoraMs?: number;
  llamadas: string[];
};

const POR_PAGINA = 40;

export async function iniciarCpnuFalso(estado: EstadoFalso) {
  const servidor = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    estado.llamadas.push(url.pathname + url.search);
    if (estado.demoraMs) await new Promise((r) => setTimeout(r, estado.demoraMs));
    // Si quien llamó se cansó de esperar, ya no hay a quién responderle
    if (res.destroyed || req.socket.destroyed) return;
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };

    if (estado.forzarStatus && (estado.fallosRestantes ?? Infinity) > 0) {
      if (estado.fallosRestantes !== undefined) estado.fallosRestantes--;
      res.writeHead(estado.forzarStatus, { "Content-Type": "text/html" });
      res.end("<html><head><title>502 Bad Gateway</title></head></html>");
      return;
    }

    const buscarPorId = (id: number) => Object.entries(estado.procesos).find(([, p]) => p.idProceso === id);

    if (url.pathname === "/Procesos/Consulta/NumeroRadicacion") {
      const numero = url.searchParams.get("numero") ?? "";
      if (/^0+$/.test(numero)) return json(404, { StatusCode: 404, Message: "Error de prueba." });
      const p = estado.procesos[numero];
      if (estado.formato === "busqueda-renombrada") return json(200, { resultados: [] });
      return json(200, {
        tipoConsulta: "NumeroRadicacion",
        procesos: p
          ? [
              {
                idProceso: p.idProceso,
                idConexion: 320,
                llaveProceso: numero,
                fechaProceso: null,
                fechaUltimaActuacion: p.actuaciones[0] ? `${p.actuaciones[0].fechaActuacion}T00:00:00` : null,
                despacho: p.despacho + " ",
                departamento: "ANTIOQUIA",
                sujetosProcesales: "Demandante/accionante: DEMANDANTE DE PRUEBA | Demandado/indiciado/causante: EMPRESA DE PRUEBA S.A.S. \r\n\t\t\t\t\t (Emplazado)",
                esPrivado: Boolean(p.esPrivado),
                cantFilas: -1,
              },
            ]
          : [],
        parametros: { numero },
        paginacion: { cantidadRegistros: p ? 1 : 0, registrosPagina: 20, cantidadPaginas: 1, pagina: 1, paginas: null },
      });
    }

    const detalle = url.pathname.match(/^\/Proceso\/Detalle\/(\d+)$/);
    if (detalle) {
      const e = buscarPorId(Number(detalle[1]));
      if (!e) return json(404, { StatusCode: 404 });
      return json(200, {
        idRegProceso: 1,
        llaveProceso: e[0],
        esPrivado: false,
        fechaProceso: null,
        codDespachoCompleto: "050013103008",
        despacho: e[1].despacho + " ",
        ponente: "juez de prueba",
        tipoProceso: "Codigo General del Proceso CC",
        claseProceso: "PROCESOS VERBALES",
        subclaseProceso: "DECLARACIÓN DE PERTENENCIA",
        recurso: null,
        ubicacion: "Software: Justicia XXI Web",
      });
    }

    const act = url.pathname.match(/^\/Proceso\/Actuaciones\/(\d+)$/);
    if (act) {
      const e = buscarPorId(Number(act[1]));
      if (!e) return json(404, { StatusCode: 404 });
      const pagina = Number(url.searchParams.get("pagina") ?? 1);
      const todas = e[1].actuaciones;
      // Así responde la Rama real a un proceso nuevo sin actuaciones (verificado el 16-dic-2026)
      if (todas.length === 0) {
        return json(404, { StatusCode: 404, Message: `No se encontraron Actuaciones para el Proceso: ${e[1].idProceso}` });
      }
      const trozo = todas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
      if (estado.formato === "actuaciones-renombradas") return json(200, { registros: trozo });
      if (estado.formato === "lista-vacia") return json(200, { actuaciones: [], paginacion: { cantidadPaginas: 1 } });
      if (estado.formato === "campos-renombrados") {
        return json(200, { actuaciones: trozo.map((a) => ({ fecha: a.fechaActuacion, nombre: a.actuacion })), paginacion: { cantidadPaginas: 1 } });
      }
      return json(200, {
        paginacion: {
          cantidadRegistros: todas.length,
          registrosPagina: POR_PAGINA,
          cantidadPaginas: Math.max(1, Math.ceil(todas.length / POR_PAGINA)),
          pagina,
          paginas: null,
        },
        actuaciones: trozo.map((a, i) => ({
          idRegActuacion: 1000 + todas.length - ((pagina - 1) * POR_PAGINA + i),
          llaveProceso: e[0],
          consActuacion: 1,
          fechaActuacion: `${a.fechaActuacion}T00:00:00`,
          actuacion: a.actuacion,
          anotacion: a.anotacion ?? "",
          fechaInicial: null,
          fechaFinal: null,
          fechaRegistro: `${a.fechaRegistro ?? a.fechaActuacion}T00:00:00`,
          codRegla: "00                              ",
          conDocumentos: Boolean(a.conDocumentos),
          cant: todas.length,
        })),
      });
    }

    // Documentos de una actuación (formato real verificado el 28-oct-2026)
    const docs = url.pathname.match(/^\/Proceso\/DocumentosActuacion\/(\d+)$/);
    if (docs) {
      const idAct = Number(docs[1]);
      const lista = estado.documentos?.[idAct] ?? [{ nombre: "01AUTO.pdf" }, { nombre: "02OFICIO_PRUEBA.pdf" }];
      return json(
        200,
        lista.map((d, i) => ({
          idRegDocumento: idAct * 10 + i + 1,
          idConexion: 320,
          consActuacion: 1,
          guidDocumento_SXXIW: "00000000-0000-0000-0000-000000000000",
          nombre: d.nombre,
          descripcion: "Cargado el: 2026-07-21, tamaño: .59 KB",
          tipo: "pdf",
          fechaCarga: "2026-07-21T00:00:00",
        }))
      );
    }
    const descarga = url.pathname.match(/^\/Descarga\/Documento\/(\d+)$/);
    if (descarga) {
      res.writeHead(200, { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename=documento-${descarga[1]}.pdf` });
      res.end("%PDF-1.4\n% documento de prueba\n%%EOF\n");
      return;
    }

    json(404, { StatusCode: 404 });
  });

  await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
  const { port } = servidor.address() as AddressInfo;
  return { base: `http://127.0.0.1:${port}`, cerrar: () => new Promise<void>((r) => servidor.close(() => r())) };
}

/** Genera N actuaciones de ejemplo, de la más nueva a la más vieja. */
export function actuacionesDeEjemplo(n: number, desde = "2026-07-22"): ActuacionFalsa[] {
  const base = new Date(desde + "T12:00:00Z").getTime();
  return Array.from({ length: n }, (_, i) => ({
    fechaActuacion: new Date(base - i * 86_400_000).toISOString().slice(0, 10),
    actuacion: i % 3 === 0 ? "Fijacion Estado" : i % 3 === 1 ? "Auto Decide" : "Memorial Al Despacho",
    anotacion: `anotación de prueba ${n - i}`,
    conDocumentos: i % 2 === 0,
  }));
}
