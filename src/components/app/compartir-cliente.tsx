"use client";

import { Check, Copy, Share2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

/**
 * "Compartir con el cliente": muestra el mensaje (editable) y lo envía por WhatsApp o lo copia.
 * El abogado decide qué compartir: nada se envía solo.
 */
export function CompartirCliente({ mensaje }: { mensaje: string }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState(mensaje);
  const [copiado, setCopiado] = useState(false);

  return (
    <div className="grid gap-2">
      <Button variant="outline" onClick={() => setAbierto((a) => !a)} aria-expanded={abierto}>
        <Share2 aria-hidden /> Compartir con el cliente
      </Button>
      {abierto && (
        <div className="grid gap-2 rounded-lg border p-3 sm:w-96">
          <label htmlFor="mensaje-cliente" className="text-sm font-medium">
            Mensaje (puedes editarlo)
          </label>
          <textarea
            id="mensaje-cliente"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={9}
            className="w-full rounded-md border bg-transparent p-2 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer">
                Enviar por WhatsApp
              </a>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard?.writeText(texto).catch(() => {});
                setCopiado(true);
                setTimeout(() => setCopiado(false), 2000);
              }}
            >
              {copiado ? <Check aria-hidden /> : <Copy aria-hidden />} {copiado ? "Copiado" : "Copiar"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">No incluye el nombre interno ni las notas del bufete.</p>
        </div>
      )}
    </div>
  );
}
