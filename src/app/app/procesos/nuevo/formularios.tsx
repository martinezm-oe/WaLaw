"use client";

import { FileSpreadsheet, FolderOpen, Upload } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { cargarExcel, registrarProceso } from "../acciones";

type Usuario = { id: string; nombre: string };

const SELECT = "h-10 w-full rounded-md border bg-transparent px-3 text-sm";

export function FormularioProceso({ usuarios, yo }: { usuarios: Usuario[]; yo: string }) {
  const [estado, enviar, cargando] = useActionState(registrarProceso, null);
  const [radicado, setRadicado] = useState("");
  const digitos = radicado.replace(/\D/g, "").length;

  return (
    <form action={enviar} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="radicado">Radicado (23 dígitos)</Label>
        <Input
          id="radicado"
          name="radicado"
          inputMode="numeric"
          autoComplete="off"
          placeholder="05001-31-03-008-2019-00450-00"
          value={radicado}
          onChange={(e) => setRadicado(e.target.value)}
          aria-invalid={digitos > 0 && digitos !== 23}
          required
        />
        <p className={`text-xs ${digitos === 23 ? "text-emerald-700" : "text-muted-foreground"}`}>
          {digitos === 23 ? "✓ 23 dígitos" : `${digitos} de 23 dígitos. Puedes pegarlo con guiones o espacios.`}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="fuente">Fuente</Label>
          <select id="fuente" name="fuente" className={SELECT} defaultValue="cpnu">
            <option value="cpnu">Rama Judicial (CPNU)</option>
            <option value="samai" disabled>SAMAI (Consejo de Estado) — próximamente</option>
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="responsable">Responsable</Label>
          <select id="responsable" name="responsable" className={SELECT} defaultValue={yo}>
            <option value="">Sin responsable</option>
            {usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre}
                {u.id === yo ? " (yo)" : ""}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="alias">Alias (opcional)</Label>
        <Input id="alias" name="alias" maxLength={120} placeholder="Ej. Pérez vs. Banco X" />
      </div>
      {estado?.error && <Alerta tipo="error">{estado.error}</Alerta>}
      <Button type="submit" size="lg" disabled={cargando || digitos !== 23}>
        {cargando ? "Registrando y consultando la Rama Judicial…" : "Registrar proceso"}
      </Button>
      {cargando && (
        <p className="text-center text-xs text-muted-foreground">
          La primera consulta puede tardar hasta 30 segundos si el proceso tiene muchas actuaciones.
        </p>
      )}
    </form>
  );
}

export function FormularioExcel() {
  const [estado, enviar, cargando] = useActionState(cargarExcel, null);
  // El botón nativo del archivo sale en el idioma del navegador ("Choose File"): usamos uno propio en español
  const [nombreArchivo, setNombreArchivo] = useState("");
  // Al terminar la carga React limpia el formulario: también el nombre mostrado
  useEffect(() => setNombreArchivo(""), [estado]);

  return (
    <div className="grid gap-4">
      <ol className="grid gap-1 text-sm text-muted-foreground">
        <li>1. Descarga la plantilla y llena un proceso por fila.</li>
        <li>2. Súbela aquí. Los repetidos o inválidos se saltan.</li>
        <li>3. Walaw hace la primera consulta de cada uno mientras sigues trabajando.</li>
      </ol>
      <Button variant="outline" asChild className="justify-self-start">
        <a href="/app/procesos/plantilla" download>
          <FileSpreadsheet aria-hidden /> Descargar plantilla
        </a>
      </Button>
      <form action={enviar} className="grid gap-3">
        <span className="text-sm font-medium" id="archivo-titulo">
          Archivo de Excel (.xlsx)
        </span>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <input
            id="archivo"
            name="archivo"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            required
            aria-labelledby="archivo-titulo"
            className="peer sr-only"
            onChange={(e) => setNombreArchivo(e.currentTarget.files?.[0]?.name ?? "")}
          />
          <label
            htmlFor="archivo"
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border bg-background px-3 text-sm font-medium shadow-xs hover:bg-accent peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50"
          >
            <FolderOpen className="size-4" aria-hidden /> Elegir archivo
          </label>
          <span className="min-w-0 break-all text-sm text-muted-foreground" data-prueba="archivo-elegido" aria-live="polite">
            {nombreArchivo || "Ningún archivo elegido"}
          </span>
        </div>
        <Button type="submit" disabled={cargando || !nombreArchivo} className="justify-self-start">
          <Upload aria-hidden /> {cargando ? "Cargando…" : "Cargar procesos"}
        </Button>
      </form>
      {estado?.error && <Alerta tipo="error">{estado.error}</Alerta>}
      {estado?.creados !== undefined && estado.creados > 0 && (
        <Alerta tipo="exito">
          Se registraron <strong>{estado.creados}</strong> procesos.{" "}
          <Link href="/app/procesos" className="font-medium underline">
            Ver procesos y su primera consulta →
          </Link>
        </Alerta>
      )}
      {estado?.limite && <Alerta tipo="info">{estado.limite}</Alerta>}
      {estado?.omitidos && estado.omitidos.length > 0 && (
        <div className="rounded-md border">
          <p className="border-b bg-muted/50 px-3 py-2 text-sm font-medium">
            {estado.omitidos.length} {estado.omitidos.length === 1 ? "fila con observación" : "filas con observaciones"}
          </p>
          <ul className="max-h-64 divide-y overflow-y-auto text-sm">
            {estado.omitidos.map((o, i) => (
              <li key={i} className="px-3 py-2">
                {o.fila > 0 && <span className="font-medium">Fila {o.fila}: </span>}
                {o.motivo}
                {o.valor && <span className="block font-mono text-xs text-muted-foreground">{o.valor}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
