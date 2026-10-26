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
