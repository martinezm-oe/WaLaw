"use client";

import { useActionState } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { guardarBufete, guardarPerfil } from "./acciones";

export function FormularioPerfil({ nombre, recibirCorreos }: { nombre: string; recibirCorreos: boolean }) {
  const [estado, enviar, cargando] = useActionState(guardarPerfil, null);
  return (
    <form action={enviar} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="nombre">Tu nombre</Label>
        <Input id="nombre" name="nombre" defaultValue={nombre} required />
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="recibir_correos" defaultChecked={recibirCorreos} className="mt-0.5 size-4 accent-primary" />
        <span>
          <span className="font-medium">Recibir correo diario</span>
          <span className="block text-muted-foreground">
            Antes de las 8:00 a. m., solo si hubo movimientos en tus procesos.
          </span>
        </span>
      </label>
      {estado?.error && <Alerta tipo="error">{estado.error}</Alerta>}
      {estado?.mensaje && <Alerta tipo="exito">{estado.mensaje}</Alerta>}
      <Button type="submit" disabled={cargando} className="justify-self-start">
        {cargando ? "Guardando…" : "Guardar"}
      </Button>
    </form>
  );
}

export function FormularioBufete({ nombre }: { nombre: string }) {
  const [estado, enviar, cargando] = useActionState(guardarBufete, null);
  return (
    <form action={enviar} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="bufete">Nombre del bufete</Label>
        <Input id="bufete" name="bufete" defaultValue={nombre} required />
      </div>
      {estado?.error && <Alerta tipo="error">{estado.error}</Alerta>}
      {estado?.mensaje && <Alerta tipo="exito">{estado.mensaje}</Alerta>}
      <Button type="submit" disabled={cargando} className="justify-self-start">
        {cargando ? "Guardando…" : "Guardar"}
      </Button>
    </form>
  );
}
