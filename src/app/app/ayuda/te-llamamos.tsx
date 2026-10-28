"use client";

import { CheckCircle2, Phone } from "lucide-react";
import { useActionState } from "react";

import { pedirLlamada } from "@/app/app/bienvenida/acciones";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { HORARIOS_LLAMADA } from "@/lib/llamadas";

/** "¿Te llamamos?": el abogado deja su número y Walaw lo llama para ayudarle a empezar. */
export function TeLlamamos({ pendiente }: { pendiente: string | null }) {
  const [estado, enviar, cargando] = useActionState(pedirLlamada, null);

  if (estado?.ok) {
    return (
      <div className="flex items-start gap-3 rounded-xl border bg-card p-5" role="status">
        <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-emerald-600" aria-hidden />
        <div>
          <p className="font-semibold">Listo. Te llamaremos al {estado.telefono}.</p>
          <p className="text-sm text-muted-foreground">
            Te contactaremos {estado.horario ? HORARIOS_LLAMADA[estado.horario] : "pronto"}, normalmente el mismo día hábil.
          </p>
        </div>
      </div>
    );
  }

  return (
    <form action={enviar} className="grid gap-4 rounded-xl border bg-card p-5 shadow-xs sm:grid-cols-2">
      <div className="flex items-start gap-3 sm:col-span-2">
        <Phone className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div>
          <h2 className="font-semibold">¿Te llamamos?</h2>
          <p className="text-sm text-muted-foreground">
            Déjanos tu número y te ayudamos a cargar tus procesos o resolvemos tus dudas por teléfono.
          </p>
        </div>
      </div>
      {pendiente && (
        <Alerta tipo="info" className="sm:col-span-2">
          Ya nos pediste una llamada el {pendiente}. Te contactaremos pronto.
        </Alerta>
      )}
      <div className="grid gap-2">
        <Label htmlFor="ll-telefono">Celular o teléfono</Label>
        <Input id="ll-telefono" name="telefono" type="tel" autoComplete="tel" inputMode="tel" placeholder="300 123 4567" required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="ll-horario">¿Cuándo te queda mejor?</Label>
        <select
          id="ll-horario"
          name="horario"
          defaultValue="cualquiera"
          className="h-9 rounded-md border bg-transparent px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <option value="manana">En la mañana</option>
          <option value="tarde">En la tarde</option>
          <option value="cualquiera">Cualquier hora</option>
        </select>
      </div>
      <div className="grid gap-2 sm:col-span-2">
        <Label htmlFor="ll-motivo">¿En qué te ayudamos? (opcional)</Label>
        <textarea
          id="ll-motivo"
          name="motivo"
          rows={2}
          maxLength={1000}
          className="rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
      </div>
      {estado?.error && (
        <Alerta tipo="error" className="sm:col-span-2">
          {estado.error}
        </Alerta>
      )}
      <Button type="submit" disabled={cargando} className="sm:col-span-2 sm:justify-self-start">
        {cargando ? "Enviando…" : "Pedir que me llamen"}
      </Button>
    </form>
  );
}
