"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

/** Si algo falla dentro de la app, se muestra esto en vez de una pantalla en blanco. */
export default function ErrorApp({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-xl font-semibold">Algo salió mal</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        No pudimos cargar esta pantalla. Tus datos están a salvo. Intenta de nuevo; si sigue pasando, escríbenos.
      </p>
      {error.digest && <p className="mt-2 font-mono text-xs text-muted-foreground">Código: {error.digest}</p>}
      <Button className="mt-6" onClick={reset}>
        Intentar de nuevo
      </Button>
    </div>
  );
}
