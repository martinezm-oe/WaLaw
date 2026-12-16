import { describe, expect, it } from "vitest";

import { enlaceWhatsApp, plantillasCliente, telefonoWhatsApp } from "@/lib/clientes";

describe("clientes", () => {
  it("normaliza celulares colombianos para WhatsApp", () => {
    expect(telefonoWhatsApp("300 123 4567")).toBe("573001234567");
    expect(telefonoWhatsApp("+57 (300) 123-4567")).toBe("573001234567");
    expect(telefonoWhatsApp("")).toBeNull();
    expect(telefonoWhatsApp(null)).toBeNull();
  });

  it("arma el enlace con el texto codificado", () => {
    expect(enlaceWhatsApp("3001234567", "Hola & chao")).toBe("https://wa.me/573001234567?text=Hola%20%26%20chao");
  });

  it("el mensaje de estado usa partes y última actuación, sin alias", () => {
    const [estado] = plantillasCliente("María Pérez", [
      {
        radicado: "11001310300120200012300",
        despacho: "JUZGADO 001 CIVIL",
        partes: "Demandante/accionante: BANCO ANDINO S.A. | Demandado/indiciado/causante: COMERCIALIZADORA",
        ultima: { fecha: "2026-10-28", actuacion: "Auto que libra mandamiento de pago" },
      },
    ]);
    expect(estado.texto).toContain("Buen día, María.");
    expect(estado.texto).toContain("BANCO ANDINO S.A.");
    expect(estado.texto).toContain("Auto que libra mandamiento de pago");
  });
});
