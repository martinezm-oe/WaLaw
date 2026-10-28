"use client";

import { useState } from "react";

import type { DiaConsultas } from "@/lib/monitor-consultas";
import { cn } from "@/lib/utils";

/** Las tres series, en orden fijo de abajo hacia arriba. "No consultado" lleva el color de alerta (estado), con su nombre. */
const SERIES = [
  { clave: "ok", nombre: "Consultados", clase: "bg-primary" },
  { clave: "noEncontrado", nombre: "No encontrados en la fuente", clase: "bg-slate-400 dark:bg-slate-500" },
  { clave: "error", nombre: "No consultados (falló la fuente)", clase: "bg-red-600 dark:bg-red-400" },
] as const;

function techoLimpio(n: number) {
  if (n <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 10].map((m) => m * p).find((v) => v >= n)!;
}

const etiquetaDia = (dia: string) =>
  new Date(`${dia}T12:00:00Z`).toLocaleDateString("es-CO", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "");

/**
 * Columnas apiladas por día: consultados / no encontrados / no consultados.
 * Leyenda siempre visible, tooltip con mouse y teclado, y tabla equivalente debajo.
 */
export function ColumnasConsultas({ dias }: { dias: DiaConsultas[] }) {
  const [activa, setActiva] = useState<number | null>(null);
  const total = (d: DiaConsultas) => d.ok + d.noEncontrado + d.error;
  const techo = techoLimpio(Math.max(...dias.map(total), 0));
  const ultima = dias.length - 1;

  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Leyenda">
        {SERIES.map((s) => (
          <li key={s.clave} className="flex items-center gap-1.5">
            <span className={cn("size-2.5 rounded-[3px]", s.clase)} aria-hidden />
            {s.nombre}
          </li>
        ))}
      </ul>

      <div className="relative mb-6 pt-4">
        <div className="pointer-events-none absolute inset-x-0 top-4 bottom-0" aria-hidden>
          {[1, 0.5, 0].map((f) => (
            <div key={f} className="absolute inset-x-0 flex items-center gap-2" style={{ top: `${(1 - f) * 100}%` }}>
              <span className="w-6 -translate-y-1/2 text-right text-[10px] text-muted-foreground tabular-nums">{Math.round(techo * f)}</span>
              <span className="h-px flex-1 -translate-y-1/2 bg-border" />
            </div>
          ))}
        </div>

        <ol className="relative ml-8 flex h-44 items-end gap-px sm:gap-0.5" aria-label="Consultas por día">
          {dias.map((d, i) => {
            const t = total(d);
            const visibles = SERIES.filter((s) => d[s.clave] > 0);
            return (
              <li key={d.dia} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                <button
                  type="button"
                  className="group flex h-full w-full flex-col items-center justify-end outline-none"
                  onPointerEnter={() => setActiva(i)}
                  onPointerLeave={() => setActiva(null)}
                  onFocus={() => setActiva(i)}
                  onBlur={() => setActiva(null)}
                  aria-label={`${etiquetaDia(d.dia)}: ${d.ok} consultados, ${d.noEncontrado} no encontrados, ${d.error} no consultados`}
                >
                  <span
                    className={cn(
                      "flex w-full max-w-5 flex-col-reverse gap-[2px] transition-opacity",
                      activa !== null && activa !== i && "opacity-60",
                      "group-focus-visible:ring-2 group-focus-visible:ring-ring"
                    )}
                    style={{ height: `${t > 0 ? Math.max((t / techo) * 100, 2) : 0}%` }}
                  >
                    {visibles.map((s, j) => (
                      <span
                        key={s.clave}
                        className={cn("min-h-[2px] w-full", s.clase, j === visibles.length - 1 && "rounded-t-[4px]")}
                        style={{ flexGrow: d[s.clave], flexBasis: 0 }}
                      />
                    ))}
                  </span>
                </button>
                <span className="absolute top-full mt-1 text-[10px] whitespace-nowrap text-muted-foreground" aria-hidden>
                  {(ultima - i) % 7 === 0 ? etiquetaDia(d.dia) : ""}
                </span>
                {activa === i && (
                  <div
                    role="tooltip"
                    className={cn(
                      "pointer-events-none absolute top-0 z-20 rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap shadow-md",
                      i > dias.length / 2 ? "right-0" : "left-0"
                    )}
                  >
                    <strong className="block text-sm">{etiquetaDia(d.dia)}</strong>
                    {SERIES.map((s) => (
                      <span key={s.clave} className="flex items-center gap-1.5">
                        <span className={cn("size-2 rounded-[2px]", s.clase)} aria-hidden />
                        <span className="text-muted-foreground">{s.nombre}:</span>
                        <span className="tabular-nums">{d[s.clave].toLocaleString("es-CO")}</span>
                      </span>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Ver como tabla</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full text-xs">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-1 font-medium">Día</th>
                <th className="py-1 text-right font-medium">Consultados</th>
                <th className="py-1 text-right font-medium">No encontrados</th>
                <th className="py-1 text-right font-medium">No consultados</th>
              </tr>
            </thead>
            <tbody>
              {[...dias].reverse().map((d) => (
                <tr key={d.dia} className="border-t">
                  <td className="py-1">{etiquetaDia(d.dia)}</td>
                  <td className="py-1 text-right tabular-nums">{d.ok}</td>
                  <td className="py-1 text-right tabular-nums">{d.noEncontrado}</td>
                  <td className="py-1 text-right tabular-nums">{d.error}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
