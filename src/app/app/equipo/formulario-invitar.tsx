"use client";

import { Check, Copy } from "lucide-react";
import { useActionState, useState } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { invitar } from "./acciones";

export function FormularioInvitar() {
  const [estado, enviar, cargando] = useActionState(invitar, null);
  const [copiado, setCopiado] = useState(false);

  return (
    <div className="grid gap-3">
      <form action={enviar} className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
        <div className="grid gap-2">
          <Label htmlFor="email">Correo del abogado</Label>
          <Input id="email" name="email" type="email" placeholder="abogado@tubufete.co" required />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rol">Rol</Label>
          <select
            id="rol"
            name="rol"
            className="h-10 rounded-md border bg-transparent px-3 text-sm"
            defaultValue="abogado"
          >
            <option value="abogado">Abogado</option>
            <option value="admin">Administrador</option>
          </select>
        </div>
        <Button type="submit" disabled={cargando}>
          {cargando ? "Invitando…" : "Invitar"}
        </Button>
      </form>
      {estado?.error && <Alerta tipo="error">{estado.error}</Alerta>}
      {estado?.mensaje && (
        <Alerta tipo="exito" className="grid gap-2">
          <span>{estado.mensaje}</span>
          {estado.enlace && (
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded bg-background px-2 py-1 text-xs">{estado.enlace}</code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(estado.enlace!);
                  setCopiado(true);
                  setTimeout(() => setCopiado(false), 2000);
                }}
              >
                {copiado ? <Check aria-hidden /> : <Copy aria-hidden />}
                {copiado ? "Copiado" : "Copiar"}
              </Button>
            </div>
          )}
        </Alerta>
      )}
    </div>
  );
}
