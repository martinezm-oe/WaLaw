import "server-only";

/** Respuesta HTTP para descargar un Excel con nombre en español y fecha de hoy. */
export function descargaExcel(archivo: Buffer, nombre: string) {
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  return new Response(new Uint8Array(archivo), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="walaw-${nombre}-${hoy}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
