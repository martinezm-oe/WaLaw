"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

export type Semana = { etiqueta: string; desde: string; valor: number };

/** Redondea hacia arriba a un número "limpio" y par para el eje (4, 10, 20, 40, 100…): su mitad también es entera. */
function techoLimpio(n: number) {
  if (n <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 10].map((m) => m * p).find((v) => v >= n)!;
}

/**
 * Columnas de una sola serie (actuaciones por semana).
 * Una serie: sin leyenda (el título dice qué es). Tooltip al pasar el mouse o con el teclado.
 * Etiquetas selectivas: solo la semana más alta y la última. Tabla equivalente debajo.
 */
export function ColumnasSemanales({ semanas, unidad }: { semanas: Semana[]; unidad: [string, string] }) {
  const [activa, setActiva] = useState<number | null>(null);
  const max = Math.max(...semanas.map((s) => s.valor), 0);
  const techo = techoLimpio(max);
  const iMax = semanas.findIndex((s) => s.valor === max && max > 0);
  const ultima = semanas.length - 1;
  const texto = (n: number) => `${n.toLocaleString("es-CO")} ${n === 1 ? unidad[0] : unidad[1]}`;

  return (
    <div>
      <div className="relative mb-6 pt-4">
        {/* Eje Y: líneas finas y recesivas */}
        <div className="pointer-events-none absolute inset-x-0 top-4 bottom-0" aria-hidden>
          {[1, 0.5, 0].map((f) => (
            <div key={f} className="absolute inset-x-0 flex items-center gap-2" style={{ top: `${(1 - f) * 100}%` }}>
              <span className="w-6 -translate-y-1/2 text-right text-[10px] text-muted-foreground tabular-nums">
                {Math.round(techo * f)}
              </span>
              <span className="h-px flex-1 -translate-y-1/2 bg-border" />
            </div>
          ))}
        </div>

        <ol className="relative ml-8 flex h-44 items-end gap-0.5" aria-label="Actuaciones por semana">
          {semanas.map((s, i) => {
            const alto = techo > 0 ? (s.valor / techo) * 100 : 0;
            const conEtiqueta = (i === iMax || i === ultima) && s.valor > 0;
            return (
              <li key={s.desde} className="relative flex h-full flex-1 flex-col items-center justify-end">
                <button
                  type="button"
                  className="group flex h-full w-full flex-col items-center justify-end outline-none"
                  onPointerEnter={() => setActiva(i)}
                  onPointerLeave={() => setActiva(null)}
                  onFocus={() => setActiva(i)}
                  onBlur={() => setActiva(null)}
                  aria-label={`Semana del ${s.etiqueta}: ${texto(s.valor)}`}
                >
                  <span
                    className={cn(
                      "relative w-full max-w-6 rounded-t-[4px] bg-primary transition-opacity",
                      activa !== null && activa !== i && "opacity-60",
                      "group-focus-visible:ring-2 group-focus-visible:ring-ring"
                    )}
                    style={{ height: `${Math.max(alto, s.valor > 0 ? 2 : 0)}%` }}
                  >
                    {/* Etiqueta encima de la barra, fuera de su altura (no la encoge) */}
                    {conEtiqueta && (
                      <span data-prueba="etiqueta-barra" className="absolute bottom-full left-1/2 mb-0.5 -translate-x-1/2 text-[11px] font-medium whitespace-nowrap text-foreground tabular-nums">
                        {s.valor.toLocaleString("es-CO")}
                      </span>
                    )}
                  </span>
                </button>
                <span className="absolute top-full mt-1 text-[10px] whitespace-nowrap text-muted-foreground" aria-hidden>
                  {i % 3 === ultima % 3 ? s.etiqueta : ""}
                </span>
                {activa === i && (
                  <div
                    role="tooltip"
                    className="pointer-events-none absolute bottom-full z-20 mb-1 rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap shadow-md"
                  >
                    <strong className="block text-sm tabular-nums">{texto(s.valor)}</strong>
                    <span className="text-muted-foreground">Semana del {s.etiqueta}</span>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Ver como tabla</summary>
        <table className="mt-2 w-full text-xs">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="py-1 font-medium">Semana del</th>
              <th className="py-1 text-right font-medium">Actuaciones</th>
            </tr>
          </thead>
          <tbody>
            {semanas.map((s) => (
              <tr key={s.desde} className="border-t">
                <td className="py-1">{s.etiqueta}</td>
                <td className="py-1 text-right tabular-nums">{s.valor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
