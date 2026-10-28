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

/** Interruptor (switch) que envía su formulario: activar/desactivar una fuente del proceso. */
export function InterruptorFuente({ activa, nombre, deshabilitado }: { activa: boolean; nombre: string; deshabilitado?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      role="switch"
      aria-checked={activa}
      disabled={pending || deshabilitado}
      className="flex w-full items-center justify-between gap-3 rounded-md py-1 text-left font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60"
    >
      <span>{nombre}</span>
      <span className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
        {pending ? (activa ? "Desactivando…" : "Revisando…") : activa ? "Activa" : "Inactiva"}
        <span
          aria-hidden
          className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${activa ? "bg-primary" : "bg-muted-foreground/30"}`}
        >
          <span
            className={`absolute top-0.5 size-4 rounded-full bg-background shadow transition-transform ${activa ? "translate-x-4" : "translate-x-0.5"}`}
          />
        </span>
      </span>
    </button>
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
