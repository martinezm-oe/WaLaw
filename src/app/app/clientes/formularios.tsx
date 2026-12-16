"use client";

import { Check, Copy, MessageCircle } from "lucide-react";
import { startTransition, useActionState, useState } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Cliente } from "@/lib/db/tipos";
import { enlaceWhatsApp, telefonoWhatsApp, type Plantilla } from "@/lib/clientes";

import { crearCliente, guardarCliente } from "./acciones";

/** Crear o editar un cliente. */
export function FormularioCliente({ cliente }: { cliente?: Cliente }) {
  const [estado, enviar, cargando] = useActionState(cliente ? guardarCliente : crearCliente, null);
  const campo = (id: keyof Cliente, etiqueta: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`cl-${id}`}>{etiqueta}</Label>
      <Input id={`cl-${id}`} name={id} defaultValue={(cliente?.[id] as string | null) ?? ""} {...props} />
    </div>
  );
  return (
    <form
      // onSubmit (no action=) para que React no borre lo escrito si el servidor rechaza un dato
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        startTransition(() => enviar(datos));
      }}
      className="grid gap-3"
    >
      {cliente && <input type="hidden" name="id" value={cliente.id} />}
      {campo("nombre", "Nombre completo o razón social", { required: true, maxLength: 160 })}
      <div className="grid gap-3 sm:grid-cols-2">
        {campo("documento", "Cédula o NIT (opcional)", { maxLength: 20, inputMode: "numeric" })}
        {campo("telefono", "Celular (opcional)", { maxLength: 20, inputMode: "tel", placeholder: "300 123 4567" })}
      </div>
      {campo("email", "Correo (opcional)", { type: "email", maxLength: 160 })}
      <div className="grid gap-1.5">
        <Label htmlFor="cl-notas">Notas internas (opcional)</Label>
        <textarea
          id="cl-notas"
          name="notas"
          defaultValue={cliente?.notas ?? ""}
          maxLength={4000}
          rows={3}
          className="w-full rounded-md border bg-transparent p-2 text-sm"
          placeholder="Solo las ve tu bufete."
        />
      </div>
      {estado?.error && <Alerta tipo="error">{estado.error}</Alerta>}
      {estado?.mensaje && <Alerta tipo="exito">{estado.mensaje}</Alerta>}
      <Button type="submit" disabled={cargando} className="justify-self-start">
        {cargando ? "Guardando…" : cliente ? "Guardar cambios" : "Crear cliente"}
      </Button>
    </form>
  );
}

/** Mensajes para el cliente: elegir plantilla, editar y enviar por WhatsApp o copiar. */
export function MensajesCliente({ telefono, plantillas }: { telefono: string | null; plantillas: Plantilla[] }) {
  const [elegida, setElegida] = useState(plantillas[0]?.id ?? "");
  const [texto, setTexto] = useState(plantillas[0]?.texto ?? "");
  const [copiado, setCopiado] = useState(false);
  const tieneWhatsApp = Boolean(telefonoWhatsApp(telefono));
  return (
    <div className="grid gap-2 text-sm">
      <label htmlFor="cl-plantilla" className="font-medium">
        Mensaje
      </label>
      <select
        id="cl-plantilla"
        value={elegida}
        onChange={(e) => {
          setElegida(e.target.value);
          setTexto(plantillas.find((p) => p.id === e.target.value)?.texto ?? "");
        }}
        className="h-10 rounded-md border bg-transparent px-3"
      >
        {plantillas.map((p) => (
          <option key={p.id} value={p.id}>
            {p.titulo}
          </option>
        ))}
      </select>
      <textarea
        aria-label="Texto del mensaje"
        id="cl-mensaje"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        rows={8}
        className="w-full rounded-md border bg-transparent p-2"
      />
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <a href={enlaceWhatsApp(telefono, texto)} target="_blank" rel="noopener noreferrer">
            <MessageCircle aria-hidden /> {tieneWhatsApp ? "Enviar por WhatsApp" : "Abrir en WhatsApp"}
          </a>
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            await navigator.clipboard?.writeText(texto).catch(() => {});
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
          }}
        >
          {copiado ? <Check aria-hidden /> : <Copy aria-hidden />} {copiado ? "Copiado" : "Copiar"}
        </Button>
      </div>
      {!tieneWhatsApp && <p className="text-xs text-muted-foreground">Agrega el celular del cliente para abrir el chat directamente.</p>}
    </div>
  );
}
