"use client";

import { CheckCircle2 } from "lucide-react";
import { useActionState } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { solicitarDemo } from "./acciones";

export function FormularioDemo() {
  const [estado, enviar, cargando] = useActionState(solicitarDemo, null);

  if (estado?.ok) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border bg-card p-8 text-center">
        <CheckCircle2 className="size-8 text-emerald-600" aria-hidden />
        <p className="text-lg font-semibold">¡Gracias! Te contactaremos pronto.</p>
        <p className="text-sm text-muted-foreground">Normalmente respondemos el mismo día hábil.</p>
      </div>
    );
  }

  return (
    <form action={enviar} className="grid gap-4 rounded-xl border bg-card p-5 shadow-sm sm:grid-cols-2 sm:p-6">
      <div className="grid gap-2">
        <Label htmlFor="d-nombre">Nombre</Label>
        <Input id="d-nombre" name="nombre" autoComplete="name" required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="d-email">Correo</Label>
        <Input id="d-email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="d-telefono">Celular (opcional)</Label>
        <Input id="d-telefono" name="telefono" type="tel" autoComplete="tel" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="d-bufete">Bufete o firma</Label>
        <Input id="d-bufete" name="bufete" autoComplete="organization" />
      </div>
      <div className="grid gap-2 sm:col-span-2">
        <Label htmlFor="d-procesos">¿Cuántos procesos vigilan aproximadamente?</Label>
        <Input id="d-procesos" name="procesos" type="number" min={1} max={100000} inputMode="numeric" />
      </div>
      <div className="grid gap-2 sm:col-span-2">
        <Label htmlFor="d-mensaje">Mensaje (opcional)</Label>
        <textarea
          id="d-mensaje"
          name="mensaje"
          rows={3}
          maxLength={2000}
          className="rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
      </div>
      {/* Campo trampa anti-spam (oculto para personas) */}
      <div aria-hidden className="absolute -left-[9999px]">
        <label>
          Sitio web <input name="sitio_web" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {estado?.error && (
        <Alerta tipo="error" className="sm:col-span-2">
          {estado.error}
        </Alerta>
      )}
      <Button type="submit" size="lg" disabled={cargando} className="sm:col-span-2">
        {cargando ? "Enviando…" : "Solicitar demo"}
      </Button>
      <p className="text-xs text-muted-foreground sm:col-span-2">
        Usamos tus datos solo para contactarte sobre Walaw.
      </p>
    </form>
  );
}
