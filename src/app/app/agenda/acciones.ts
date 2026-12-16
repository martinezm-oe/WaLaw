"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { inicioDesdeFormulario, TIPOS_EVENTO } from "@/lib/agenda";
import type { TipoEvento } from "@/lib/db/tipos";
import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

export type EstadoEvento = { error?: string } | null;

const uuid = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "");
  return /^[0-9a-f-]{36}$/.test(s) ? s : null;
};
/** Solo rutas internas de la app (evita redirecciones a otros sitios). */
const volverA = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "");
  return s.startsWith("/app/") && !s.startsWith("//") ? s : "/app/agenda";
};

function leer(form: FormData) {
  const tipo = String(form.get("tipo") ?? "audiencia") as TipoEvento;
  const titulo = String(form.get("titulo") ?? "").trim().slice(0, 160);
  const todoElDia = form.get("todo_el_dia") === "on";
  const inicio = inicioDesdeFormulario(String(form.get("fecha") ?? ""), todoElDia ? null : String(form.get("hora") ?? ""));
  const duracion = Number(form.get("duracion") ?? 60);
  if (!TIPOS_EVENTO.some((t) => t.valor === tipo)) return { error: "Escoge el tipo de compromiso." } as const;
  if (titulo.length < 2) return { error: "Escribe qué es (por ejemplo: Audiencia inicial)." } as const;
  if (!inicio) return { error: "Escoge una fecha válida." } as const;
  if (!todoElDia && !/^\d{2}:\d{2}$/.test(String(form.get("hora") ?? ""))) return { error: "Escribe la hora o marca «Todo el día»." } as const;
  return {
    datos: {
      tipo,
      titulo,
      inicio,
      todo_el_dia: todoElDia,
      duracion_min: Number.isFinite(duracion) ? Math.min(1440, Math.max(5, Math.round(duracion))) : 60,
      lugar: String(form.get("lugar") ?? "").trim().slice(0, 300) || null,
      notas: String(form.get("notas") ?? "").trim().slice(0, 2000) || null,
      proceso_id: uuid(form.get("proceso")),
      cliente_id: uuid(form.get("cliente")),
      responsable_id: uuid(form.get("responsable")),
    },
  } as const;
}

function refrescar(d: { proceso_id: string | null; cliente_id: string | null }) {
  revalidatePath("/app/agenda");
  revalidatePath("/app");
  if (d.proceso_id) revalidatePath(`/app/procesos/${d.proceso_id}`);
  if (d.cliente_id) revalidatePath(`/app/clientes/${d.cliente_id}`);
}

export async function guardarEvento(_: EstadoEvento, form: FormData): Promise<EstadoEvento> {
  await obtenerSesion();
  const r = leer(form);
  if ("error" in r) return { error: r.error };
  const id = uuid(form.get("id"));
  const supabase = await createClient();
  const { error } = id ? await supabase.from("eventos").update(r.datos).eq("id", id) : await supabase.from("eventos").insert(r.datos);
  if (error) return { error: "No se pudo guardar. Revisa el proceso, el cliente y el responsable e intenta de nuevo." };
  refrescar(r.datos);
  redirect(volverA(form.get("volver")));
}

export async function eliminarEvento(form: FormData) {
  await obtenerSesion();
  const id = uuid(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  const { data } = await supabase.from("eventos").delete().eq("id", id).select("proceso_id, cliente_id").maybeSingle();
  if (data) refrescar(data);
  redirect(volverA(form.get("volver")));
}
