import { describe, expect, it } from "vitest";

import { crearCalendario } from "@/lib/calendario";

const evento = {
  uid: "abc",
  fin: "2026-10-30",
  titulo: "Vence término: Traslado; recurso, de reposición — Ejecutivo Banco Andino de Colombia S.A. contra Comercializadora del Norte",
  descripcion: "Línea 1\nLínea 2",
  url: "https://walaw-ten.vercel.app/app/procesos/1",
};

describe("crearCalendario", () => {
  const ics = crearCalendario([evento], new Date("2026-10-29T12:00:00Z"));
  const lineas = ics.split("\r\n");

  it("es un calendario válido con un evento de día completo el día del vencimiento", () => {
    expect(lineas[0]).toBe("BEGIN:VCALENDAR");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261030");
    expect(ics).toContain("DTEND;VALUE=DATE:20261031");
    expect(ics).toContain("UID:abc@walaw");
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  });

  it("escapa comas, punto y coma y saltos de línea", () => {
    const desplegado = ics.replace(/\r\n /g, "");
    expect(desplegado).toContain("Traslado\\; recurso\\, de reposición");
    expect(desplegado).toContain("DESCRIPTION:Línea 1\\nLínea 2");
  });

  it("ninguna línea pasa de 75 bytes (líneas largas plegadas)", () => {
    for (const l of lineas) expect(Buffer.byteLength(l, "utf8")).toBeLessThanOrEqual(75);
  });

  it("incluye un recordatorio el día anterior", () => {
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics).toContain("TRIGGER:-PT15H");
  });
});
