import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { correoConfigurado, enviarCorreosEnLote, esc, plantillaCorreo, type Correo } from "@/lib/correo";
import { pesos, PLANES } from "@/lib/planes";
import { fechaBogota } from "@/lib/suscripcion";
import { todasLasFilas } from "@/lib/supabase/paginar";

import { urlApp } from "./diario";

/** Días (calendario de Colombia) que faltan para que termine la prueba: 0 = termina hoy, -1 = terminó ayer. */
export function diasParaFinDePrueba(fechaFin: string, ahora = new Date()) {
  const fin = fechaBogota(new Date(fechaFin));
  return Math.round((Date.parse(`${fin}T12:00:00Z`) - Date.parse(`${fechaBogota(ahora)}T12:00:00Z`)) / 86_400_000);
}

/** Avisos: 3 días antes, el día en que termina y el día siguiente (ya sin vigilancia). */
export const DIAS_DE_AVISO = [3, 0, -1] as const;

/** El plan más pequeño en el que caben los procesos del bufete. */
export function planSugerido(procesos: number) {
  return PLANES.find((p) => p.procesos >= procesos) ?? PLANES[PLANES.length - 1];
}

export function construirCorreoFinPrueba(
  datos: { nombre: string; email: string; bufete: string; dias: number; procesos: number; nuevas: number },
  base = urlApp()
): Correo {
  const plan = planSugerido(datos.procesos);
  // Solo se invita a responder si las respuestas llegan a alguien (CORREO_AVISOS_WALAW)
  const responderA = process.env.CORREO_AVISOS_WALAW || undefined;
  const comoActivar = responderA ? "Para activarlo, responde este correo y te ayudamos." : "Para activarlo, escríbenos desde la página de planes.";
  const { dias } = datos;
  const asunto =
    dias > 0
      ? `Tu prueba de Walaw termina en ${dias} ${dias === 1 ? "día" : "días"}`
      : dias === 0
        ? "Tu prueba de Walaw termina hoy"
        : "Tu prueba de Walaw terminó: tus procesos ya no se están vigilando";
  const situacion =
    dias >= 0
      ? `<p style="line-height:1.5">La prueba gratuita de <strong>${esc(datos.bufete)}</strong> ${dias === 0 ? "termina hoy" : `termina en ${dias} ${dias === 1 ? "día" : "días"}`}. Después, Walaw dejará de consultar tus procesos y de enviarte avisos.</p>`
      : `<p style="line-height:1.5">La prueba gratuita de <strong>${esc(datos.bufete)}</strong> terminó. <strong>Walaw ya no está consultando tus procesos</strong> ni enviando avisos. Tus datos siguen guardados.</p>`;
  const resumen =
    datos.procesos > 0
      ? `<p style="line-height:1.5">En la prueba, Walaw vigiló <strong>${datos.procesos} ${datos.procesos === 1 ? "proceso" : "procesos"}</strong> y detectó <strong>${datos.nuevas} ${datos.nuevas === 1 ? "actuación nueva" : "actuaciones nuevas"}</strong>.</p>`
      : "";
  const sugerencia = `<p style="line-height:1.5">Para tus procesos, el plan <strong>${esc(plan.nombre)}</strong> (hasta ${plan.procesos.toLocaleString("es-CO")} procesos) cuesta ${pesos(plan.mensual)} al mes. ${comoActivar}</p>`;
  const html = plantillaCorreo(
    `Hola, ${datos.nombre.split(" ")[0]}`,
    `${situacion}${resumen}${sugerencia}
     <p style="margin:24px 0 0"><a href="${base}/planes" style="background:#1e2a4a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Ver planes</a></p>`
  );
  const texto = [
    `Hola, ${datos.nombre}.`,
    asunto + ".",
    datos.procesos > 0 ? `En la prueba, Walaw vigiló ${datos.procesos} procesos y detectó ${datos.nuevas} actuaciones nuevas.` : "",
    `Plan sugerido: ${plan.nombre} (${pesos(plan.mensual)} al mes). ${comoActivar}`,
    `${base}/planes`,
  ]
    .filter(Boolean)
    .join("\n");
  return { para: datos.email, asunto, html, texto, responderA };
}

/** Lo llama el cierre del día: avisa a los administradores de los bufetes cuya prueba termina pronto. */
export async function enviarAvisosFinDePrueba(db: SupabaseClient, ahora = new Date()): Promise<{ enviados: number; error?: string }> {
  if (!correoConfigurado()) return { enviados: 0 };
  // Rango amplio de fechas y luego filtro exacto por días calendario de Colombia
  const desde = new Date(ahora.getTime() - 3 * 86_400_000).toISOString();
  const hasta = new Date(ahora.getTime() + 5 * 86_400_000).toISOString();
  const { data: bufetes } = await todasLasFilas((i, f) =>
    db
      .from("organizaciones")
      .select("id, nombre, fecha_fin_prueba")
      .eq("estado_suscripcion", "prueba")
      .gte("fecha_fin_prueba", desde)
      .lte("fecha_fin_prueba", hasta)
      .order("id")
      .range(i, f)
  );
  const aAvisar = (bufetes as { id: string; nombre: string; fecha_fin_prueba: string }[])
    .map((b) => ({ ...b, dias: diasParaFinDePrueba(b.fecha_fin_prueba, ahora) }))
    .filter((b) => (DIAS_DE_AVISO as readonly number[]).includes(b.dias));
  if (aAvisar.length === 0) return { enviados: 0 };

  const correos: Correo[] = [];
  for (const b of aAvisar) {
    const [{ data: admins }, { count: procesos }, { count: nuevas }] = await Promise.all([
      db.from("usuarios").select("nombre, email").eq("organizacion_id", b.id).eq("rol", "admin"),
      db.from("procesos").select("id", { count: "exact", head: true }).eq("organizacion_id", b.id).eq("archivado", false),
      db.from("actuaciones").select("id", { count: "exact", head: true }).eq("organizacion_id", b.id).eq("es_nueva", true),
    ]);
    for (const a of admins ?? []) {
      correos.push(construirCorreoFinPrueba({ nombre: a.nombre, email: a.email, bufete: b.nombre, dias: b.dias, procesos: procesos ?? 0, nuevas: nuevas ?? 0 }));
    }
  }
  const r = await enviarCorreosEnLote(correos);
  return { enviados: r.enviados, error: r.error };
}
