"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Cuando hay procesos "pendientes" (p. ej. tras una carga masiva), hace su primera
 * consulta de a pocos y muestra el avance. Se puede cerrar la página: el robot diario
 * los consultará de todos modos.
 */
export function ProcesadorPendientes({ pendientes }: { pendientes: number }) {
  const router = useRouter();
  const [restantes, setRestantes] = useState(pendientes);
  const [hechos, setHechos] = useState(0);
  const [error, setError] = useState(false);
  const total = useRef(pendientes);
  const corriendo = useRef(false);

  useEffect(() => {
    if (corriendo.current || pendientes === 0) return;
    corriendo.current = true;
    (async () => {
      let quedan = pendientes;
      while (quedan > 0) {
        const res = await fetch("/api/procesos/consultar-pendientes", { method: "POST" }).catch(() => null);
        if (!res?.ok) {
          setError(true);
          break;
        }
        const r = (await res.json()) as { procesados: number; restantes: number };
        if (r.procesados === 0) break;
        quedan = r.restantes;
        setHechos((h) => h + r.procesados);
        setRestantes(r.restantes);
        router.refresh();
      }
      corriendo.current = false;
    })();
  }, [pendientes, router]);

  if (restantes === 0 && !error) return null;
  const pct = Math.round((hechos / Math.max(total.current, 1)) * 100);

  return (
    <div className="mb-4 rounded-lg border bg-primary/5 p-3 text-sm" role="status">
      {error ? (
        <p>No se pudo terminar la primera consulta. El robot diario la hará esta madrugada.</p>
      ) : (
        <>
          <p className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Consultando la Rama Judicial: {hechos} de {total.current} procesos…
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-primary/10">
            <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Puedes seguir usando Walaw; esto continúa mientras esta página esté abierta.</p>
        </>
      )}
    </div>
  );
}
