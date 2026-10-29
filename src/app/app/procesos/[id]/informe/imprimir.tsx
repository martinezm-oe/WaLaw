"use client";

import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Abre el diálogo de impresión del navegador (ahí se elige "Guardar como PDF"). */
export function BotonImprimir() {
  return (
    <Button onClick={() => window.print()}>
      <Printer aria-hidden /> Imprimir o guardar PDF
    </Button>
  );
}
