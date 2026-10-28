import "server-only";

import ExcelJS from "exceljs";

import type { Fuente } from "@/lib/db/tipos";
import { normalizarRadicado } from "@/lib/fuentes";

const AZUL = "FF1E2A4A";

function encabezado(hoja: ExcelJS.Worksheet) {
  const fila = hoja.getRow(1);
  fila.font = { bold: true, color: { argb: "FFFFFFFF" } };
  fila.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } };
  fila.alignment = { vertical: "middle" };
  fila.height = 22;
  hoja.views = [{ state: "frozen", ySplit: 1 }];
}

async function aBuffer(libro: ExcelJS.Workbook) {
  return Buffer.from(await libro.xlsx.writeBuffer());
}

// ---------------------------------------------------------------------
// Plantilla de carga masiva
// ---------------------------------------------------------------------

export const COLUMNAS_PLANTILLA = ["Radicado", "Fuente", "Alias", "Correo del responsable"] as const;

export async function crearPlantillaProcesos(): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = "Walaw";

  const hoja = libro.addWorksheet("Procesos");
  hoja.columns = [
    { header: "Radicado", key: "radicado", width: 28 },
    { header: "Fuente", key: "fuente", width: 12 },
    { header: "Alias", key: "alias", width: 36 },
    { header: "Correo del responsable", key: "responsable", width: 32 },
  ];
  encabezado(hoja);
  // El radicado como texto: Excel no debe convertirlo en número (perdería los ceros y dígitos)
  hoja.getColumn("radicado").numFmt = "@";
  for (let f = 2; f <= 1000; f++) {
    hoja.getCell(`B${f}`).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: ['"cpnu,samai"'],
      showErrorMessage: true,
      errorTitle: "Fuente no válida",
      error: "Escribe cpnu (Rama Judicial) o samai (Consejo de Estado).",
    };
  }

  const ayuda = libro.addWorksheet("Instrucciones");
  ayuda.getColumn(1).width = 110;
  [
    "CÓMO LLENAR LA PLANTILLA DE WALAW",
    "",
    "1. Un proceso por fila, empezando en la fila 2 de la hoja 'Procesos'.",
    "2. Radicado: los 23 dígitos (puedes pegarlo con guiones o espacios, Walaw los quita).",
    "3. Fuente: 'cpnu' para la Rama Judicial (por defecto si la dejas vacía) o 'samai' para lo contencioso administrativo.",
    "4. Alias (opcional): un nombre corto para reconocer el proceso, ej. 'Pérez vs. Banco X'.",
    "5. Correo del responsable (opcional): el correo con el que el abogado entra a Walaw. Si lo dejas vacío, el proceso queda sin responsable.",
    "6. Guarda el archivo y súbelo en Walaw → Procesos → Registrar → Carga masiva.",
    "",
    "Los procesos repetidos o con radicado inválido se saltan y Walaw te dice cuáles fueron.",
  ].forEach((t, i) => {
    const c = ayuda.getCell(`A${i + 1}`);
    c.value = t;
    if (i === 0) c.font = { bold: true, size: 14 };
  });

  return aBuffer(libro);
}

// ---------------------------------------------------------------------
// Lectura de la carga masiva
// ---------------------------------------------------------------------

export type FilaProceso = {
  fila: number;
  radicado: string;
  fuente: Fuente;
  alias: string | null;
  responsableEmail: string | null;
};

export type ErrorFila = { fila: number; valor: string; motivo: string };

const MAX_FILAS = 2000;

function textoCelda(c: ExcelJS.Cell): string {
  const v = c.value;
  if (v == null) return "";
  if (typeof v === "object") {
    if ("text" in v) return String(v.text ?? "");
    if ("result" in v) return String(v.result ?? "");
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("hyperlink" in v) return String((v as { text?: string }).text ?? "");
  }
  return String(v);
}

export async function leerProcesosDeExcel(datos: ArrayBuffer): Promise<{ filas: FilaProceso[]; errores: ErrorFila[] }> {
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(datos);
  } catch {
    return { filas: [], errores: [{ fila: 0, valor: "", motivo: "El archivo no es un Excel válido (.xlsx)." }] };
  }
  const hoja = libro.getWorksheet("Procesos") ?? libro.worksheets[0];
  if (!hoja) return { filas: [], errores: [{ fila: 0, valor: "", motivo: "El archivo no tiene hojas." }] };

  const filas: FilaProceso[] = [];
  const errores: ErrorFila[] = [];
  const vistos = new Set<string>();

  hoja.eachRow({ includeEmpty: false }, (row, n) => {
    if (n === 1) return; // encabezados
    if (filas.length + errores.length >= MAX_FILAS) return;
    const [crudo, fuenteTxt, alias, responsable] = [1, 2, 3, 4].map((i) => textoCelda(row.getCell(i)).trim());
    if (!crudo && !fuenteTxt && !alias && !responsable) return;

    // Un número de 23 dígitos no cabe exacto en Excel: si la celda es numérica, el radicado ya está dañado
    if (typeof row.getCell(1).value === "number" || /e\+/i.test(crudo)) {
      errores.push({ fila: n, valor: crudo, motivo: "Excel convirtió el radicado en número y lo dañó. Pon la columna en formato Texto." });
      return;
    }
    const radicado = normalizarRadicado(crudo);
    if (!radicado) {
      errores.push({ fila: n, valor: crudo, motivo: "El radicado debe tener 23 dígitos." });
      return;
    }
    const fuente = (fuenteTxt.toLowerCase() || "cpnu") as Fuente;
    if (fuente !== "cpnu" && fuente !== "samai") {
      errores.push({ fila: n, valor: fuenteTxt, motivo: "La fuente debe ser cpnu o samai." });
      return;
    }
    const clave = `${radicado}|${fuente}`;
    if (vistos.has(clave)) {
      errores.push({ fila: n, valor: radicado, motivo: "Está repetido en el archivo." });
      return;
    }
    vistos.add(clave);
    filas.push({
      fila: n,
      radicado,
      fuente,
      alias: alias ? alias.slice(0, 120) : null,
      responsableEmail: responsable ? responsable.toLowerCase() : null,
    });
  });

  return { filas, errores };
}

// ---------------------------------------------------------------------
// Reportes
// ---------------------------------------------------------------------

type Columna = { titulo: string; clave: string; ancho: number; fecha?: boolean };

/** Crea un libro con una hoja tipo tabla: encabezado azul, filtros, columnas de fecha como fecha real. */
async function libroTabla(nombreHoja: string, columnas: Columna[], filas: Record<string, unknown>[], titulo?: string) {
  const libro = new ExcelJS.Workbook();
  libro.creator = "Walaw";
  const hoja = libro.addWorksheet(nombreHoja);
  hoja.columns = columnas.map((c) => ({ header: c.titulo, key: c.clave, width: c.ancho }));
  encabezado(hoja);
  for (const f of filas) {
    const fila: Record<string, unknown> = {};
    for (const c of columnas) {
      const v = f[c.clave];
      // Las fechas AAAA-MM-DD van como fecha de Excel (se pueden ordenar y filtrar)
      fila[c.clave] = c.fecha && typeof v === "string" && v ? new Date(v.slice(0, 10) + "T12:00:00Z") : (v ?? "");
    }
    hoja.addRow(fila);
  }
  columnas.forEach((c, i) => {
    if (c.fecha) hoja.getColumn(i + 1).numFmt = "dd/mm/yyyy";
  });
  hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, filas.length + 1), column: columnas.length } };
  if (titulo) {
    libro.title = titulo;
    hoja.headerFooter.oddHeader = `&L${titulo}&RGenerado por Walaw`;
  }
  return { libro, hoja };
}

export type FilaProcesoReporte = {
  radicado: string;
  alias: string | null;
  fuente: string;
  despacho: string | null;
  partes: string | null;
  clase: string | null;
  responsable: string | null;
  estado: string;
  fecha_ultima_actuacion: string | null;
  ultima_consulta: string | null;
  archivado: boolean;
};

const ESTADOS: Record<string, string> = { ok: "Al día", error: "No consultado", pendiente: "Pendiente", no_encontrado: "No encontrado" };

export async function exportarProcesos(filas: FilaProcesoReporte[]) {
  const { libro } = await libroTabla(
    "Procesos",
    [
      { titulo: "Radicado", clave: "radicado", ancho: 26 },
      { titulo: "Alias", clave: "alias", ancho: 28 },
      { titulo: "Fuente", clave: "fuente", ancho: 10 },
      { titulo: "Despacho", clave: "despacho", ancho: 44 },
      { titulo: "Clase", clave: "clase", ancho: 24 },
      { titulo: "Partes", clave: "partes", ancho: 60 },
      { titulo: "Responsable", clave: "responsable", ancho: 24 },
      { titulo: "Estado", clave: "estado", ancho: 14 },
      { titulo: "Última actuación", clave: "fecha_ultima_actuacion", ancho: 16, fecha: true },
      { titulo: "Última consulta", clave: "ultima_consulta", ancho: 16, fecha: true },
      { titulo: "Archivado", clave: "archivado", ancho: 11 },
    ],
    filas.map((f) => ({
      ...f,
      fuente: f.fuente.toUpperCase(),
      estado: ESTADOS[f.estado] ?? f.estado,
      archivado: f.archivado ? "Sí" : "No",
    })),
    "Procesos del bufete"
  );
  return aBuffer(libro);
}

export type FilaActuacionReporte = {
  fecha: string | null;
  radicado: string;
  alias: string | null;
  despacho: string | null;
  responsable: string | null;
  actuacion: string;
  anotacion: string | null;
  fecha_inicio_termino: string | null;
  fecha_fin_termino: string | null;
  detectada: string;
};

export async function exportarActuaciones(filas: FilaActuacionReporte[], desde: string, hasta: string) {
  const { libro } = await libroTabla(
    "Actuaciones",
    [
      { titulo: "Fecha", clave: "fecha", ancho: 12, fecha: true },
      { titulo: "Radicado", clave: "radicado", ancho: 26 },
      { titulo: "Alias", clave: "alias", ancho: 26 },
      { titulo: "Despacho", clave: "despacho", ancho: 40 },
      { titulo: "Responsable", clave: "responsable", ancho: 22 },
      { titulo: "Actuación", clave: "actuacion", ancho: 30 },
      { titulo: "Anotación", clave: "anotacion", ancho: 60 },
      { titulo: "Inicio término", clave: "fecha_inicio_termino", ancho: 14, fecha: true },
      { titulo: "Fin término", clave: "fecha_fin_termino", ancho: 14, fecha: true },
      { titulo: "Detectada por Walaw", clave: "detectada", ancho: 18, fecha: true },
    ],
    filas as unknown as Record<string, unknown>[],
    `Actuaciones del ${desde} al ${hasta}`
  );
  return aBuffer(libro);
}

export type FilaRegistro = { abogado: string; email: string; rol: string; procesos: { radicado: string; alias: string | null; despacho: string | null; fecha_ultima_actuacion: string | null; estado: string }[] };

/** Informe de registro: una hoja resumen + el detalle de qué procesos tiene cada abogado. */
export async function exportarRegistro(abogados: FilaRegistro[], sinResponsable: FilaRegistro["procesos"]) {
  const { libro, hoja } = await libroTabla(
    "Resumen",
    [
      { titulo: "Abogado", clave: "abogado", ancho: 30 },
      { titulo: "Correo", clave: "email", ancho: 32 },
      { titulo: "Rol", clave: "rol", ancho: 14 },
      { titulo: "Procesos a cargo", clave: "total", ancho: 16 },
      { titulo: "No consultados", clave: "errores", ancho: 15 },
    ],
    [
      ...abogados.map((a) => ({
        abogado: a.abogado,
        email: a.email,
        rol: a.rol === "admin" ? "Administrador" : "Abogado",
        total: a.procesos.length,
        errores: a.procesos.filter((p) => p.estado === "error").length,
      })),
      { abogado: "Sin responsable", email: "", rol: "", total: sinResponsable.length, errores: sinResponsable.filter((p) => p.estado === "error").length },
    ],
    "Informe de registro"
  );
  hoja.addRow({});
  const totalFila = hoja.addRow({ abogado: "TOTAL", total: abogados.reduce((s, a) => s + a.procesos.length, 0) + sinResponsable.length });
  totalFila.font = { bold: true };

  const detalle = libro.addWorksheet("Detalle");
  detalle.columns = [
    { header: "Abogado", key: "abogado", width: 28 },
    { header: "Radicado", key: "radicado", width: 26 },
    { header: "Alias", key: "alias", width: 28 },
    { header: "Despacho", key: "despacho", width: 44 },
    { header: "Última actuación", key: "fecha", width: 16 },
    { header: "Estado", key: "estado", width: 14 },
  ];
  encabezado(detalle);
  detalle.getColumn("fecha").numFmt = "dd/mm/yyyy";
  const filas = [...abogados.map((a) => ({ nombre: a.abogado, procesos: a.procesos })), { nombre: "Sin responsable", procesos: sinResponsable }];
  for (const g of filas) {
    for (const p of g.procesos) {
      detalle.addRow({
        abogado: g.nombre,
        radicado: p.radicado,
        alias: p.alias ?? "",
        despacho: p.despacho ?? "",
        fecha: p.fecha_ultima_actuacion ? new Date(p.fecha_ultima_actuacion + "T12:00:00Z") : "",
        estado: ESTADOS[p.estado] ?? p.estado,
      });
    }
  }
  detalle.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, detalle.rowCount), column: 6 } };
  return aBuffer(libro);
}

// ---------------------------------------------------------------------
// Informe de una carga de radicados pegados
// ---------------------------------------------------------------------

export type FilaInformeCarga = { radicado: string; resultado: string; despacho: string; partes: string; detalle: string };

export async function exportarInformeCarga(filas: FilaInformeCarga[]) {
  const { libro } = await libroTabla(
    "Informe de la carga",
    [
      { titulo: "Radicado", clave: "radicado", ancho: 28 },
      { titulo: "Resultado", clave: "resultado", ancho: 36 },
      { titulo: "Despacho", clave: "despacho", ancho: 44 },
      { titulo: "Partes", clave: "partes", ancho: 60 },
      { titulo: "Detalle", clave: "detalle", ancho: 50 },
    ],
    filas,
    "Informe de la carga de radicados"
  );
  return aBuffer(libro);
}
