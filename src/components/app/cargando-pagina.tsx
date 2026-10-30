import { Loader2 } from "lucide-react";

/**
 * Lo que se ve mientras llega una página de la app. Sin esto, al tocar un enlace del menú
 * la pantalla no cambiaba hasta que el servidor respondía (en Vercel, a veces 1–2 s) y
 * parecía que el toque no había funcionado.
 */
export function CargandoPagina() {
  return (
    <div role="status" aria-live="polite" data-cargando className="grid gap-6">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Cargando…
      </p>
      <div aria-hidden className="grid animate-pulse gap-4">
        <div className="h-7 w-48 rounded-md bg-muted" />
        <div className="h-4 w-72 max-w-full rounded-md bg-muted" />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="h-24 rounded-xl bg-muted" />
          <div className="h-24 rounded-xl bg-muted" />
        </div>
        <div className="h-40 rounded-xl bg-muted" />
      </div>
    </div>
  );
}
