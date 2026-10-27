"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import type { EstadoFormulario } from "./acciones";

type EstadoConValores = (NonNullable<EstadoFormulario> & { valores?: Record<string, string>; intento?: number }) | null;

export type Campo = {
  nombre: string;
  etiqueta: string;
  tipo?: string;
  autoComplete?: string;
  valor?: string;
  soloLectura?: boolean;
  ayuda?: string;
};

/** Formulario genérico para las pantallas de acceso: campos + botón + mensajes. */
export function FormularioAuth({
  accion,
  campos,
  ocultos = {},
  boton,
  botonCargando,
  pedirAceptacion = false,
}: {
  accion: (estado: EstadoFormulario, form: FormData) => Promise<EstadoFormulario>;
  campos: Campo[];
  ocultos?: Record<string, string>;
  boton: string;
  botonCargando: string;
  /** Casilla obligatoria para aceptar términos y política de datos (registro e invitación) */
  pedirAceptacion?: boolean;
}) {
  // React limpia el formulario después de enviarlo: guardamos lo escrito (menos contraseñas)
  // para no obligar a la persona a escribir todo de nuevo si hubo un error.
  const [estado, enviar, cargando] = useActionState(
    async (previo: EstadoConValores, form: FormData): Promise<EstadoConValores> => {
      const valores: Record<string, string> = {};
      for (const c of campos) {
        if (c.tipo !== "password") valores[c.nombre] = String(form.get(c.nombre) ?? "");
      }
      const resultado = await accion(previo, form);
      return { ...resultado, valores, intento: (previo?.intento ?? 0) + 1 };
    },
    null
  );

  if (estado?.mensaje) return <Alerta tipo="exito">{estado.mensaje}</Alerta>;

  return (
    <form action={enviar} className="grid gap-4">
      {Object.entries(ocultos).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {campos.map((c) => (
        <div key={c.nombre} className="grid gap-2">
          <Label htmlFor={c.nombre}>{c.etiqueta}</Label>
          <Input
            id={c.nombre}
            name={c.nombre}
            type={c.tipo ?? "text"}
            autoComplete={c.autoComplete}
            key={`${c.nombre}-${estado?.intento ?? 0}`}
            defaultValue={estado?.valores?.[c.nombre] ?? c.valor}
            readOnly={c.soloLectura}
            required
          />
          {c.ayuda && <p className="text-xs text-muted-foreground">{c.ayuda}</p>}
        </div>
      ))}
      {pedirAceptacion && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="acepto" value="1" required className="mt-0.5 size-4 shrink-0 accent-primary" />
          <span>
            Acepto los{" "}
            <Link href="/terminos" target="_blank" className="font-medium text-primary underline-offset-4 hover:underline">
              términos de uso
            </Link>{" "}
            y autorizo el tratamiento de mis datos según la{" "}
            <Link href="/privacidad" target="_blank" className="font-medium text-primary underline-offset-4 hover:underline">
              política de datos
            </Link>
            .
          </span>
        </label>
      )}
      {estado?.error && <Alerta tipo="error">{estado.error}</Alerta>}
      <Button type="submit" size="lg" disabled={cargando}>
        {cargando ? botonCargando : boton}
      </Button>
    </form>
  );
}
