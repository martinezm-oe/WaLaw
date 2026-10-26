"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useEffect } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";

import { marcarAvisosLeidos } from "../acciones";

export function BotonConsultar() {
  const { pending } = useFormStatus();
  return (
    <Button variant="outline" disabled={pending}>
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
      {pending ? "Consultando…" : "Consultar ahora"}
    </Button>
  );
}

export function BotonEnviar({ children, ...props }: React.ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return (
    <Button disabled={pending} {...props}>
      {children}
    </Button>
  );
}

/** Botón que pide confirmación antes de enviar el formulario (acciones irreversibles). */
export function BotonConfirmar({ mensaje, children, ...props }: React.ComponentProps<typeof Button> & { mensaje: string }) {
  return (
    <Button
      {...props}
      onClick={(e) => {
        if (!confirm(mensaje)) e.preventDefault();
      }}
    >
      {children}
    </Button>
  );
}

export function MarcarLeidos({ procesoId }: { procesoId: string }) {
  useEffect(() => {
    marcarAvisosLeidos(procesoId);
  }, [procesoId]);
  return null;
}
