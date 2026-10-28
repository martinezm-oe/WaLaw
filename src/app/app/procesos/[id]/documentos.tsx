"use client";

import { ChevronDown, ExternalLink, FileText, Loader2 } from "lucide-react";
import { useId, useState } from "react";

type Documento = { id: number; nombre: string; descripcion: string | null; url: string };
type Estado =
  | { tipo: "cerrado" }
  | { tipo: "cargando" }
  | { tipo: "listo"; documentos: Documento[] }
  | { tipo: "error"; mensaje: string };

/**
 * "Ver documentos" de una actuación: pide la lista a la Rama Judicial solo cuando el abogado la abre
 * (Walaw no guarda copias) y enlaza a cada documento oficial.
 */
export function DocumentosActuacion({ actuacionId }: { actuacionId: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: "cerrado" });
  const [abierto, setAbierto] = useState(false);
  const panel = useId();

  async function cargar() {
    setEstado({ tipo: "cargando" });
    try {
      const r = await fetch(`/api/actuaciones/${actuacionId}/documentos`);
      const datos = (await r.json().catch(() => ({}))) as { documentos?: Documento[]; error?: string };
      if (!r.ok || !Array.isArray(datos.documentos)) {
        setEstado({ tipo: "error", mensaje: datos.error ?? "No se pudo consultar la lista de documentos." });
      } else {
        setEstado({ tipo: "listo", documentos: datos.documentos });
      }
    } catch {
      setEstado({ tipo: "error", mensaje: "Sin conexión. Revisa tu internet e intenta de nuevo." });
    }
  }

  function alternar() {
    const abrir = !abierto;
    setAbierto(abrir);
    if (abrir && (estado.tipo === "cerrado" || estado.tipo === "error")) void cargar();
  }

  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={alternar}
        aria-expanded={abierto}
        aria-controls={panel}
        className="inline-flex items-center gap-1 rounded-sm text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <FileText className="size-3.5" aria-hidden />
        {abierto ? "Ocultar documentos" : "Ver documentos"}
        <ChevronDown className={`size-3.5 transition-transform ${abierto ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {abierto && (
        <div id={panel} className="mt-2 rounded-md border bg-background p-2 text-sm" aria-live="polite">
          {estado.tipo === "cargando" && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Consultando los documentos en la Rama Judicial…
            </p>
          )}
          {estado.tipo === "error" && (
            <div className="grid gap-1">
              <p className="text-destructive">{estado.mensaje}</p>
              <button
                type="button"
                onClick={() => void cargar()}
                className="justify-self-start rounded-sm font-medium text-primary outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                Intentar de nuevo
              </button>
            </div>
          )}
          {estado.tipo === "listo" &&
            (estado.documentos.length === 0 ? (
              <p className="text-muted-foreground">La Rama Judicial no tiene documentos públicos para esta actuación.</p>
            ) : (
              <ul className="grid gap-1.5">
                {estado.documentos.map((d) => (
                  <li key={d.id} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="min-w-0 break-words">
                      <span className="font-medium">{d.nombre}</span>
                      {d.descripcion && <span className="block text-xs text-muted-foreground">{d.descripcion}</span>}
                    </span>
                    <a
                      href={d.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline"
                    >
                      Abrir <ExternalLink className="size-3.5" aria-hidden />
                      <span className="sr-only">{d.nombre} (se abre en la Rama Judicial, en otra pestaña)</span>
                    </a>
                  </li>
                ))}
              </ul>
            ))}
          <p className="mt-2 text-xs text-muted-foreground">Documentos oficiales de la Rama Judicial. Walaw no guarda copias.</p>
        </div>
      )}
    </div>
  );
}
