"use client";

import { Archive, ArchiveRestore, Newspaper, Trash2, UserCheck, X } from "lucide-react";
import { useActionState, useCallback, useEffect, useRef, useState } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";

import { accionMasiva } from "./acciones";

/**
 * Envuelve la lista de procesos: los checkbox con name="ids" se seleccionan y
 * aparece una barra con las acciones masivas (asignar responsable, archivar, eliminar).
 */
export function SeleccionMasiva({
  children,
  usuarios,
  esAdmin,
  archivados,
  hayProcesos,
}: {
  children: React.ReactNode;
  usuarios: { id: string; nombre: string }[];
  esAdmin: boolean;
  archivados: boolean;
  hayProcesos: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [seleccion, setSeleccion] = useState(0);
  const [estado, enviar, cargando] = useActionState(accionMasiva, null);

  const contar = () => setSeleccion(formRef.current?.querySelectorAll<HTMLInputElement>('input[name="ids"]:checked').length ?? 0);
  const marcarTodos = useCallback((v: boolean) => {
    const form = formRef.current;
    if (!form) return;
    form.querySelectorAll<HTMLInputElement>('input[name="ids"]').forEach((c) => {
      // Al marcar, solo los visibles (la tabla en computador o las tarjetas en celular)
      if (c.offsetParent !== null || !v) c.checked = v;
    });
    if (!v) form.querySelectorAll<HTMLInputElement>('input[aria-label^="Seleccionar todos"]').forEach((c) => (c.checked = false));
    setSeleccion(form.querySelectorAll('input[name="ids"]:checked').length);
  }, []);

  // Tras una acción exitosa, limpiar la selección
  useEffect(() => {
    if (estado?.mensaje) marcarTodos(false);
  }, [estado, marcarTodos]);

  return (
    <form ref={formRef} action={enviar} onChange={contar} className="grid grid-cols-1 gap-3">
      {estado?.mensaje && <Alerta tipo="exito">{estado.mensaje}</Alerta>}
      {estado?.error && <Alerta tipo="error">{estado.error}</Alerta>}
      {hayProcesos && (
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            aria-label="Seleccionar todos los de esta página"
            onChange={(e) => marcarTodos(e.target.checked)}
          />
          Seleccionar todos
        </label>
      )}
      {children}

      {seleccion > 0 && (
        <div
          role="toolbar"
          aria-label="Acciones con los procesos seleccionados"
          className="fixed inset-x-2 bottom-20 z-50 mx-auto flex max-w-3xl flex-wrap items-center gap-2 rounded-xl border bg-background p-3 shadow-lg md:bottom-6"
        >
          <span className="text-sm font-medium">
            {seleccion} {seleccion === 1 ? "seleccionado" : "seleccionados"}
          </span>
          <select
            name="responsable"
            className="h-9 min-w-0 flex-1 rounded-md border bg-transparent px-2 text-sm"
            aria-label="Responsable"
            defaultValue=""
          >
            <option value="">Sin responsable</option>
            {usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre}
              </option>
            ))}
          </select>
          <Button size="sm" name="accion" value="asignar" disabled={cargando}>
            <UserCheck aria-hidden /> Asignar
          </Button>
          {archivados ? (
            <Button size="sm" variant="outline" name="accion" value="reactivar" disabled={cargando}>
              <ArchiveRestore aria-hidden /> Reactivar
            </Button>
          ) : (
            <Button size="sm" variant="outline" name="accion" value="archivar" disabled={cargando}>
              <Archive aria-hidden /> Archivar
            </Button>
          )}
          <div className="flex min-w-0 basis-full items-center gap-2 sm:basis-auto">
            <select
              name="fuente_accion"
              className="h-9 min-w-0 flex-1 rounded-md border bg-transparent px-2 text-sm"
              aria-label="Publicaciones procesales"
              defaultValue="publicaciones-activar"
            >
              <option value="publicaciones-activar">Activar Publicaciones procesales</option>
              <option value="publicaciones-desactivar">Desactivar Publicaciones procesales</option>
            </select>
            <Button size="sm" variant="outline" name="accion" value="fuentes" disabled={cargando}>
              <Newspaper aria-hidden /> Aplicar
            </Button>
          </div>
          {esAdmin && (
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              name="accion"
              value="eliminar"
              disabled={cargando}
              onClick={(e) => {
                if (!confirm(`¿Eliminar ${seleccion} procesos con todas sus actuaciones? No se puede deshacer.`))
                  e.preventDefault();
              }}
            >
              <Trash2 aria-hidden /> Eliminar
            </Button>
          )}
          <Button type="button" size="icon" variant="ghost" aria-label="Quitar selección" onClick={() => marcarTodos(false)}>
            <X aria-hidden />
          </Button>
        </div>
      )}
    </form>
  );
}
