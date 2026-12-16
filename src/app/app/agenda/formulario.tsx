"use client";

import { startTransition, useActionState, useState } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { partesBogota, TIPOS_EVENTO } from "@/lib/agenda";
import type { Evento } from "@/lib/db/tipos";

import { guardarEvento } from "./acciones";

type Opcion = { id: string; nombre: string };
const DURACIONES = [
  [15, "15 minutos"],
  [30, "30 minutos"],
  [45, "45 minutos"],
  [60, "1 hora"],
  [90, "1 hora y media"],
  [120, "2 horas"],
  [180, "3 horas"],
  [240, "4 horas"],
  [480, "8 horas"],
] as const;
const select = "h-10 w-full min-w-0 rounded-md border bg-transparent px-3 text-sm";

/** Crear o editar un compromiso de la agenda. */
export function FormularioEvento({
  evento,
  procesos,
  clientes,
  usuarios,
  inicial = {},
  volver,
}: {
  evento?: Evento;
  procesos: Opcion[];
  clientes: Opcion[];
  usuarios: Opcion[];
  inicial?: { proceso?: string; cliente?: string; responsable?: string };
  volver: string;
}) {
  const [estado, enviar, cargando] = useActionState(guardarEvento, null);
  const [todoElDia, setTodoElDia] = useState(evento?.todo_el_dia ?? false);
  const partes = evento ? partesBogota(evento.inicio) : null;
  return (
    <form
      // onSubmit (no action=) para que React no borre lo escrito si el servidor rechaza un dato
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        startTransition(() => enviar(datos));
      }}
      className="grid gap-3 [&>*]:min-w-0"
    >
      {evento && <input type="hidden" name="id" value={evento.id} />}
      <input type="hidden" name="volver" value={volver} />
      <div className="grid gap-3 sm:grid-cols-[180px_1fr] [&>*]:min-w-0">
        <div className="grid gap-1.5">
          <Label htmlFor="ev-tipo">Tipo</Label>
          <select id="ev-tipo" name="tipo" defaultValue={evento?.tipo ?? "audiencia"} className={select}>
            {TIPOS_EVENTO.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.etiqueta}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ev-titulo">Qué es</Label>
          <Input id="ev-titulo" name="titulo" required maxLength={160} defaultValue={evento?.titulo ?? ""} placeholder="Ej.: Audiencia inicial (art. 372 CGP)" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_1fr] [&>*]:min-w-0">
        <div className="grid gap-1.5">
          <Label htmlFor="ev-fecha">Fecha</Label>
          <Input id="ev-fecha" name="fecha" type="date" required defaultValue={partes?.fecha ?? ""} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ev-hora">Hora</Label>
          <Input id="ev-hora" name="hora" type="time" disabled={todoElDia} required={!todoElDia} defaultValue={evento && !evento.todo_el_dia ? partes?.hora : "09:00"} />
        </div>
        <div className="col-span-2 grid gap-1.5 sm:col-span-1">
          <Label htmlFor="ev-duracion">Duración</Label>
          <select id="ev-duracion" name="duracion" disabled={todoElDia} defaultValue={String(evento?.duracion_min ?? 60)} className={select}>
            {DURACIONES.map(([m, texto]) => (
              <option key={m} value={m}>
                {texto}
              </option>
            ))}
          </select>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="todo_el_dia" checked={todoElDia} onChange={(e) => setTodoElDia(e.target.checked)} className="size-4" />
        Todo el día (por ejemplo, un vencimiento)
      </label>
      <div className="grid gap-1.5">
        <Label htmlFor="ev-lugar">Lugar o enlace (opcional)</Label>
        <Input id="ev-lugar" name="lugar" maxLength={300} defaultValue={evento?.lugar ?? ""} placeholder="Sala 3, Palacio de Justicia · o el enlace de Teams" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3 [&>*]:min-w-0">
        <div className="grid gap-1.5">
          <Label htmlFor="ev-proceso">Proceso (opcional)</Label>
          <select id="ev-proceso" name="proceso" defaultValue={evento?.proceso_id ?? inicial.proceso ?? ""} className={select}>
            <option value="">Ninguno</option>
            {procesos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ev-cliente">Cliente (opcional)</Label>
          <select id="ev-cliente" name="cliente" defaultValue={evento?.cliente_id ?? inicial.cliente ?? ""} className={select}>
            <option value="">Ninguno</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ev-responsable">Responsable</Label>
          <select id="ev-responsable" name="responsable" defaultValue={evento?.responsable_id ?? inicial.responsable ?? ""} className={select}>
            <option value="">Sin responsable</option>
            {usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="ev-notas">Notas (opcional)</Label>
        <textarea id="ev-notas" name="notas" maxLength={2000} rows={2} defaultValue={evento?.notas ?? ""} className="w-full rounded-md border bg-transparent p-2 text-sm" />
      </div>
      {estado?.error && <Alerta tipo="error">{estado.error}</Alerta>}
      <Button type="submit" disabled={cargando} className="justify-self-start">
        {cargando ? "Guardando…" : evento ? "Guardar cambios" : "Agregar a la agenda"}
      </Button>
    </form>
  );
}
