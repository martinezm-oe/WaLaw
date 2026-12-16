"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { cupoProcesos, mensajeLimite } from "@/lib/cupos";
import type { Fuente, Proceso } from "@/lib/db/tipos";
import { leerProcesosDeExcel, type ErrorFila } from "@/lib/excel";
import { normalizarRadicado } from "@/lib/fuentes";
import { obtenerSesion, organizacionActiva } from "@/lib/sesion";
import { createAdminClient } from "@/lib/supabase/admin";
import { todasLasFilas } from "@/lib/supabase/paginar";
import { createClient } from "@/lib/supabase/server";
import { actualizarProceso } from "@/lib/vigilancia";
import { actualizarFuentesComplementarias } from "@/lib/vigilancia-fuentes";

export type EstadoRegistro = { error?: string } | null;

const SAMAI_NO_DISPONIBLE =
  "La consulta automática en SAMAI todavía no está disponible. Si el proceso es de un juzgado o tribunal de la Rama Judicial (civil, laboral, familia, penal…), regístralo con la fuente Rama Judicial (CPNU).";
const SIN_SUSCRIPCION =
  "Tu periodo de prueba terminó: Walaw no está vigilando procesos de tu bufete. Elige un plan en /planes para seguir.";
/** Pausa mínima entre dos consultas manuales del mismo proceso (respeto con la Rama Judicial) */
const PAUSA_CONSULTA_MANUAL_MS = 60_000;
/**
 * Vercel corta las acciones a los 60 s (maxDuration de la página). La consulta a la Rama se corta antes
 * (deja margen para guardar las actuaciones) y, si no alcanzó, el proceso queda "No consultado" y el robot lo reintenta.
 */
const LIMITE_CONSULTA_MS = 42_000;

/** Registra un proceso y hace de una vez la primera consulta a la fuente. */
export async function registrarProceso(_: EstadoRegistro, form: FormData): Promise<EstadoRegistro> {
  const { organizacion } = await obtenerSesion();
  if (!organizacionActiva(organizacion)) return { error: SIN_SUSCRIPCION };
  const radicado = normalizarRadicado(String(form.get("radicado") ?? ""));
  if (!radicado) return { error: "El radicado debe tener exactamente 23 dígitos." };
  // SAMAI aún no se consulta (pendiente de decisión): no se registran procesos que Walaw no podría vigilar
  if (form.get("fuente") === "samai") return { error: SAMAI_NO_DISPONIBLE };
  const fuente: Fuente = "cpnu";
  const alias = String(form.get("alias") ?? "").trim().slice(0, 120) || null;
  const responsable = String(form.get("responsable") ?? "") || null;

  const inicio = Date.now();
  const supabase = await createClient();
  if ((await cupoProcesos(supabase, organizacion)).disponibles === 0) return { error: mensajeLimite(organizacion, "procesos") };
  const { data: proceso, error } = await supabase
    .from("procesos")
    .insert({ radicado, fuente, alias, responsable_id: responsable })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") return { error: "Ese proceso ya está registrado en tu bufete." };
    return { error: "No se pudo registrar el proceso. Intenta de nuevo." };
  }

  // Primera consulta inmediata. Si la Rama está caída, el proceso queda "no consultado"
  // y el robot lo reintenta: el registro no se pierde.
  try {
    // Con tope de tiempo: si la Rama está muy lenta, el abogado ve "No consultado" en vez de una pantalla de error
    await actualizarProceso(createAdminClient(), proceso as Proceso, { completa: true, limite: inicio + LIMITE_CONSULTA_MS });
  } catch {
    // Se registra igual; el detalle mostrará el estado
  }

  revalidatePath("/app/procesos");
  redirect(`/app/procesos/${proceso.id}?nuevo=1`);
}

export type EstadoCarga = {
  error?: string;
  /** Aviso cuando parte del archivo no cupo en el plan */
  limite?: string;
  creados?: number;
  omitidos?: ErrorFila[];
} | null;

/** Carga masiva desde la plantilla de Excel. Los procesos quedan "pendientes" de su primera consulta. */
export async function cargarExcel(_: EstadoCarga, form: FormData): Promise<EstadoCarga> {
  const { organizacion } = await obtenerSesion();
  if (!organizacionActiva(organizacion)) return { error: SIN_SUSCRIPCION };
  const archivo = form.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Elige el archivo de Excel." };
  if (archivo.size > 5 * 1024 * 1024) return { error: "El archivo pesa más de 5 MB." };
  if (!archivo.name.toLowerCase().endsWith(".xlsx")) return { error: "El archivo debe ser .xlsx (Excel)." };

  const { filas, errores } = await leerProcesosDeExcel(await archivo.arrayBuffer());
  if (filas.length === 0) {
    return { error: errores[0]?.fila === 0 ? errores[0].motivo : "No se encontraron procesos válidos.", omitidos: errores };
  }

  const supabase = await createClient();
  const [{ data: usuarios }, { data: existentes }] = await Promise.all([
    supabase.from("usuarios").select("id, email"),
    todasLasFilas((desde, hasta) => supabase.from("procesos").select("radicado, fuente").order("id").range(desde, hasta)),
  ]);
  const porCorreo = new Map((usuarios ?? []).map((u) => [String(u.email).toLowerCase(), u.id as string]));
  const yaEstan = new Set((existentes ?? []).map((p) => `${p.radicado}|${p.fuente}`));

  const omitidos = [...errores];
  const nuevos = [];
  for (const f of filas) {
    if (yaEstan.has(`${f.radicado}|${f.fuente}`)) {
      omitidos.push({ fila: f.fila, valor: f.radicado, motivo: "Ya estaba registrado." });
      continue;
    }
    let responsable_id: string | null = null;
    if (f.responsableEmail) {
      responsable_id = porCorreo.get(f.responsableEmail) ?? null;
      if (!responsable_id) {
        omitidos.push({
          fila: f.fila,
          valor: f.responsableEmail,
          motivo: "Ese correo no es de tu equipo: el proceso se registró sin responsable.",
        });
      }
    }
    nuevos.push({ radicado: f.radicado, fuente: f.fuente, alias: f.alias, responsable_id });
  }

  // Solo se registran los que caben en el plan; los demás se informan como omitidos
  const { disponibles } = await cupoProcesos(supabase, organizacion);
  if (nuevos.length > disponibles) {
    const sobran = nuevos.splice(disponibles);
    const filaDe = new Map(filas.map((f) => [`${f.radicado}|${f.fuente}`, f.fila]));
    for (const p of sobran) {
      omitidos.push({ fila: filaDe.get(`${p.radicado}|${p.fuente}`) ?? 0, valor: p.radicado, motivo: "No cabe en tu plan." });
    }
    if (nuevos.length === 0) return { error: mensajeLimite(organizacion, "procesos"), omitidos };
  }

  let creados = 0;
  for (let i = 0; i < nuevos.length; i += 200) {
    const { data, error } = await supabase.from("procesos").insert(nuevos.slice(i, i + 200)).select("id");
    if (error) return { error: "Hubo un problema guardando los procesos. Intenta de nuevo.", creados, omitidos };
    creados += data?.length ?? 0;
  }

  revalidatePath("/app/procesos");
  const limite = omitidos.some((o) => o.motivo === "No cabe en tu plan.") ? mensajeLimite(organizacion, "procesos") : undefined;
  return { creados, omitidos: omitidos.sort((a, b) => a.fila - b.fila), limite };
}

/** Consulta ahora mismo un proceso (botón "Consultar ahora"). */
export async function consultarAhora(form: FormData) {
  const { organizacion } = await obtenerSesion();
  if (!organizacionActiva(organizacion)) return;
  const id = String(form.get("id"));
  const supabase = await createClient();
  // Leer con la sesión del usuario: RLS garantiza que sea de su bufete
  const { data: proceso } = await supabase.from("procesos").select("*").eq("id", id).single();
  if (!proceso) return;
  // Varios clics seguidos no deben convertirse en varias consultas a la Rama
  if (proceso.ultima_consulta && Date.now() - new Date(proceso.ultima_consulta).getTime() < PAUSA_CONSULTA_MANUAL_MS) return;
  const completa = proceso.estado_consulta === "pendiente" || proceso.fecha_ultima_actuacion === null;
  const inicio = Date.now();
  const admin = createAdminClient();
  await actualizarProceso(admin, proceso as Proceso, { completa, limite: inicio + LIMITE_CONSULTA_MS });
  // Fuentes complementarias activas, con un tope de tiempo (el portal a veces es muy lento; el robot reintenta).
  // Nunca pasan de los 52 s de la acción.
  try {
    const limite = Math.min(inicio + 52_000, Math.max(inicio + 30_000, Date.now() + 8_000));
    await actualizarFuentesComplementarias(admin, proceso as Proceso, { limite });
  } catch {
    // El robot las revisa en la próxima revisión
  }
  revalidatePath(`/app/procesos/${id}`);
  revalidatePath("/app/procesos");
}

// ---------------------------------------------------------------------
// Detalle del proceso
// ---------------------------------------------------------------------

/**
 * Deja Publicaciones Procesales activa/inactiva en esos procesos: cambia las filas que ya existen
 * y crea las que faltan (el usuario solo puede cambiar "activa"; RLS limita a su bufete).
 */
async function guardarFuente(supabase: Awaited<ReturnType<typeof createClient>>, ids: string[], activa: boolean) {
  const { data: existentes, error } = await supabase
    .from("proceso_fuentes")
    .update({ activa })
    .in("proceso_id", ids)
    .eq("fuente", "publicaciones")
    .select("proceso_id");
  if (error) return false;
  const ya = new Set((existentes ?? []).map((f) => f.proceso_id as string));
  const faltan = ids.filter((x) => !ya.has(x));
  if (faltan.length === 0) return true;
  const { error: errorInsertar } = await supabase
    .from("proceso_fuentes")
    .insert(faltan.map((proceso_id) => ({ proceso_id, fuente: "publicaciones", activa })));
  return !errorInsertar;
}

/**
 * Activa o desactiva una fuente complementaria (Publicaciones Procesales) en un proceso.
 * Al activarla se revisa de una vez (últimos días, sin avisos la primera vez).
 */
export async function cambiarFuente(form: FormData) {
  const { organizacion } = await obtenerSesion();
  const id = String(form.get("id"));
  const fuente = String(form.get("fuente"));
  const activa = form.get("activa") === "1";
  if (fuente !== "publicaciones") return;
  const supabase = await createClient();
  // Con la sesión del usuario: RLS y el disparador garantizan que el proceso sea de su bufete
  if (!(await guardarFuente(supabase, [id], activa))) return;
  if (activa && organizacionActiva(organizacion)) {
    const { data: proceso } = await supabase.from("procesos").select("id, organizacion_id, radicado, responsable_id, archivado").eq("id", id).single();
    if (proceso && !proceso.archivado) {
      try {
        await actualizarFuentesComplementarias(createAdminClient(), proceso, { soloFuente: "publicaciones", limite: Date.now() + 25_000 });
      } catch {
        // El robot lo vuelve a intentar en la próxima revisión
      }
    }
  }
  revalidatePath(`/app/procesos/${id}`);
}

export async function guardarDatosProceso(form: FormData) {
  await obtenerSesion();
  const id = String(form.get("id"));
  const alias = String(form.get("alias") ?? "").trim().slice(0, 120) || null;
  const responsable = String(form.get("responsable") ?? "") || null;
  const cambios: { alias: string | null; responsable_id: string | null; cliente_id?: string | null } = { alias, responsable_id: responsable };
  // Solo se toca el cliente si el formulario lo trae (otros formularios no lo envían)
  if (form.has("cliente")) cambios.cliente_id = String(form.get("cliente") ?? "") || null;
  const supabase = await createClient();
  await supabase.from("procesos").update(cambios).eq("id", id);
  if (cambios.cliente_id) revalidatePath(`/app/clientes/${cambios.cliente_id}`);
  revalidatePath(`/app/procesos/${id}`);
  revalidatePath("/app/procesos");
}

export async function agregarNota(form: FormData) {
  await obtenerSesion();
  const id = String(form.get("id"));
  const texto = String(form.get("texto") ?? "").trim().slice(0, 4000);
  if (!texto) return;
  const supabase = await createClient();
  await supabase.from("notas").insert({ proceso_id: id, texto });
  revalidatePath(`/app/procesos/${id}`);
}

export async function borrarNota(form: FormData) {
  await obtenerSesion();
  const supabase = await createClient();
  await supabase.from("notas").delete().eq("id", String(form.get("nota")));
  revalidatePath(`/app/procesos/${String(form.get("id"))}`);
}

export async function archivarProceso(form: FormData) {
  const { organizacion } = await obtenerSesion();
  const id = String(form.get("id"));
  const archivar = form.get("archivar") === "1";
  const supabase = await createClient();
  // Reactivar vuelve a ocupar un cupo del plan
  if (!archivar && (await cupoProcesos(supabase, organizacion)).disponibles === 0) redirect(`/app/procesos/${id}?limite=1`);
  await supabase.from("procesos").update({ archivado: archivar }).eq("id", id);
  revalidatePath("/app/procesos");
  revalidatePath(`/app/procesos/${id}`);
}

export async function eliminarProceso(form: FormData) {
  const { perfil } = await obtenerSesion();
  if (perfil.rol !== "admin") return;
  const supabase = await createClient();
  await supabase.from("procesos").delete().eq("id", String(form.get("id")));
  revalidatePath("/app/procesos");
  redirect("/app/procesos");
}

/** Al abrir un proceso, sus avisos para esta persona quedan como leídos. */
export async function marcarAvisosLeidos(procesoId: string) {
  const { perfil } = await obtenerSesion();
  const supabase = await createClient();
  const { count } = await supabase
    .from("notificaciones")
    .update({ leida: true }, { count: "exact" })
    .eq("proceso_id", procesoId)
    .eq("usuario_id", perfil.id)
    .eq("leida", false);
  if (count) revalidatePath("/app", "layout");
}

// ---------------------------------------------------------------------
// Acciones masivas
// ---------------------------------------------------------------------

export type EstadoMasivo = { mensaje?: string; error?: string } | null;

export async function accionMasiva(_: EstadoMasivo, form: FormData): Promise<EstadoMasivo> {
  const { perfil, organizacion } = await obtenerSesion();
  const ids = form.getAll("ids").map(String).filter((x) => /^[0-9a-f-]{36}$/.test(x));
  let accion = String(form.get("accion") ?? "");
  if (accion === "fuentes") accion = String(form.get("fuente_accion") ?? "");
  if (ids.length === 0) return { error: "Selecciona al menos un proceso." };
  const supabase = await createClient();
  const uno = ids.length === 1;
  const n = `${ids.length} ${uno ? "proceso" : "procesos"}`;
  const hecho = (verbo: string) => `${n} ${verbo}${uno ? "" : "s"}.`; // "1 proceso archivado." / "3 procesos archivados."

  if (accion === "asignar") {
    const responsable = String(form.get("responsable") ?? "") || null;
    const { error } = await supabase.from("procesos").update({ responsable_id: responsable }).in("id", ids);
    if (error) return { error: "No se pudo asignar el responsable." };
    revalidatePath("/app/procesos");
    return { mensaje: responsable ? `Responsable asignado a ${n}.` : `Se quitó el responsable de ${n}.` };
  }
  if (accion === "archivar" || accion === "reactivar") {
    if (accion === "reactivar") {
      const { count } = await supabase.from("procesos").select("id", { count: "exact", head: true }).in("id", ids).eq("archivado", true);
      const { disponibles } = await cupoProcesos(supabase, organizacion);
      if ((count ?? 0) > disponibles) {
        return { error: `Solo caben ${disponibles} procesos más en tu plan. ${mensajeLimite(organizacion, "procesos")}` };
      }
    }
    const { error } = await supabase.from("procesos").update({ archivado: accion === "archivar" }).in("id", ids);
    if (error) return { error: "No se pudo actualizar." };
    revalidatePath("/app/procesos");
    return { mensaje: hecho(accion === "archivar" ? "archivado" : "reactivado") };
  }
  if (accion === "publicaciones-activar" || accion === "publicaciones-desactivar") {
    const activa = accion === "publicaciones-activar";
    if (!(await guardarFuente(supabase, ids, activa))) return { error: "No se pudo cambiar la fuente." };
    revalidatePath("/app/procesos");
    return {
      mensaje: activa
        ? `Publicaciones procesales activada en ${n}. Walaw la revisa en la próxima revisión (madrugada y 3:00 p. m.).`
        : `Publicaciones procesales desactivada en ${n}.`,
    };
  }
  if (accion === "eliminar") {
    if (perfil.rol !== "admin") return { error: "Solo el administrador puede eliminar procesos." };
    const { error } = await supabase.from("procesos").delete().in("id", ids);
    if (error) return { error: "No se pudieron eliminar." };
    revalidatePath("/app/procesos");
    return { mensaje: hecho("eliminado") };
  }
  return { error: "Acción no válida." };
}
