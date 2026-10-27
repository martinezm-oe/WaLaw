import { describe, expect, it } from "vitest";

import { todasLasFilas } from "@/lib/supabase/paginar";

// Simula Supabase: nunca devuelve más de 1000 filas por consulta
function tabla(n: number) {
  const filas = Array.from({ length: n }, (_, i) => i);
  const llamadas: [number, number][] = [];
  const consulta = async (desde: number, hasta: number) => {
    llamadas.push([desde, hasta]);
    return { data: filas.slice(desde, Math.min(hasta + 1, desde + 1000)), error: null };
  };
  return { consulta, llamadas };
}

describe("todasLasFilas", () => {
  it("trae más de 1000 filas sin perder ni repetir", async () => {
    const { consulta } = tabla(2500);
    const { data } = await todasLasFilas(consulta);
    expect(data).toHaveLength(2500);
    expect(new Set(data).size).toBe(2500);
  });

  it("con exactamente 1000 filas hace una consulta extra vacía y para", async () => {
    const { consulta, llamadas } = tabla(1000);
    expect((await todasLasFilas(consulta)).data).toHaveLength(1000);
    expect(llamadas).toEqual([[0, 999], [1000, 1999]]);
  });

  it("respeta el tope", async () => {
    const { consulta } = tabla(5000);
    expect((await todasLasFilas(consulta, 1500)).data).toHaveLength(1500);
  });

  it("devuelve el error sin seguir", async () => {
    const { data, error } = await todasLasFilas(async () => ({ data: null, error: { message: "caída" } }));
    expect(error?.message).toBe("caída");
    expect(data).toEqual([]);
  });
});
