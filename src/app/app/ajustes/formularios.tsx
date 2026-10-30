"use client";

import { useActionState, useState } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { eliminarBufete, guardarBufete, guardarPerfil } from "./acciones";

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
          <span className="font-medium">Recibir correos de Walaw</span>
          <span className="block text-muted-foreground">
            El correo diario antes de las 8:00 a. m. (solo si hubo movimientos en tus procesos) y el resumen de los lunes.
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

/** Zona de peligro: eliminar el bufete. El botón solo se activa al escribir el nombre exacto. */
export function EliminarBufete({ nombre }: { nombre: string }) {
  const [estado, enviar, cargando] = useActionState(eliminarBufete, null);
  const [escrito, setEscrito] = useState("");
  const coincide = escrito.trim().toLowerCase() === nombre.trim().toLowerCase();
  return (
    <form action={enviar} className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        Se borran para siempre los procesos, actuaciones, notas y avisos del bufete, y las cuentas de todas las personas del
        equipo. No se puede deshacer. Si quieres conservar algo, descarga antes los reportes en Excel.
      </p>
      <div className="grid gap-2">
        <Label htmlFor="confirmacion" className="block leading-snug">
          Para confirmar, escribe <strong>{nombre}</strong>
        </Label>
        <Input id="confirmacion" name="confirmacion" autoComplete="off" value={escrito} onChange={(e) => setEscrito(e.target.value)} />
      </div>
      {estado?.error && <Alerta tipo="error">{estado.error}</Alerta>}
      <Button type="submit" variant="destructive" disabled={!coincide || cargando} className="justify-self-start">
        {cargando ? "Eliminando…" : "Eliminar el bufete y todos sus datos"}
      </Button>
    </form>
  );
}
