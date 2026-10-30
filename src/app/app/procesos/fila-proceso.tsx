"use client";

import type { MouseEvent, ReactNode } from "react";

/**
 * Fila de la tabla de procesos (computador): un clic en cualquier parte de la fila abre el proceso.
 * Reenvía el clic al enlace de la fila (así se ve la barra de "cargando" igual que al tocar el radicado).
 * No interfiere con la casilla de selección, otros enlaces ni con seleccionar texto.
 */
export function FilaProceso({ children }: { children: ReactNode }) {
  function alHacerClic(e: MouseEvent<HTMLTableRowElement>) {
    const destino = e.target as HTMLElement;
    if (destino.closest("a, button, input, label, select, textarea, [data-sin-abrir]")) return;
    if (window.getSelection()?.toString()) return;
    e.currentTarget.querySelector<HTMLAnchorElement>("a[data-enlace-fila]")?.click();
  }
  return (
    <tr className="cursor-pointer hover:bg-accent/50" onClick={alHacerClic} data-prueba="fila-proceso">
      {children}
    </tr>
  );
}
