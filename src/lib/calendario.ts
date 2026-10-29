/** Archivos de calendario (.ics, RFC 5545) para los términos publicados por los despachos. */

export type EventoTermino = {
  uid: string; // estable: actualizar el mismo evento si se descarga otra vez
  fin: string; // AAAA-MM-DD: el término vence ese día (evento de día completo)
  titulo: string;
  descripcion: string;
  url: string;
};

/** Escapa texto según RFC 5545 (barra, punto y coma, coma y saltos de línea). */
function esc(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Corta líneas a 75 octetos como pide el estándar (las continuaciones empiezan con un espacio). */
function plegar(linea: string) {
  const bytes = Buffer.from(linea, "utf8");
  if (bytes.length <= 75) return linea;
  const partes: string[] = [];
  let actual = "";
  for (const ch of linea) {
    if (Buffer.byteLength(actual + ch, "utf8") > (partes.length ? 74 : 75)) {
      partes.push(actual);
      actual = "";
    }
    actual += ch;
  }
  partes.push(actual);
  return partes.join("\r\n ");
}

const fecha = (d: string) => d.replaceAll("-", "");
const diaSiguiente = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

export function crearCalendario(eventos: EventoTermino[], ahora = new Date()) {
  const marca = ahora.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lineas = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Walaw//Terminos//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Walaw · Términos",
    ...eventos.flatMap((e) => [
      "BEGIN:VEVENT",
      `UID:${e.uid}@walaw`,
      `DTSTAMP:${marca}`,
      `DTSTART;VALUE=DATE:${fecha(e.fin)}`,
      `DTEND;VALUE=DATE:${fecha(diaSiguiente(e.fin))}`,
      `SUMMARY:${esc(e.titulo)}`,
      `DESCRIPTION:${esc(e.descripcion)}`,
      `URL:${e.url}`,
      "TRANSP:TRANSPARENT",
      // Recordatorio el día anterior a las 9:00 a. m. (15 horas antes del inicio del día de vencimiento)
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(e.titulo)}`,
      "TRIGGER:-PT15H",
      "END:VALARM",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return lineas.map(plegar).join("\r\n") + "\r\n";
}
