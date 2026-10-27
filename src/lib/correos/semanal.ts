import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { correoConfigurado, enviarCorreosEnLote, esc, plantillaCorreo, type Correo } from "@/lib/correo";
import { radicadoLegible, titulo } from "@/lib/formato";
import { todasLasFilas } from "@/lib/supabase/paginar";

import { urlApp } from "./diario";

type ProcesoMin = {
  id: string;
  organizacion_id: string;
  alias: string | null;
  radicado: string;
  despacho: string | null;
  responsable_id: string | null;
  estado_consulta: string;
  fecha_ultima_actuacion: string | null;
};
type UsuarioMin = { id: string; organizacion_id: string; nombre: string; email: string; rol: string; recibir_correos: boolean };

const nombreDe = (p: ProcesoMin) => p.alias || titulo(p.despacho) || radicadoLegible(p.radicado);
const fila = (izq: string, der: string) =>
  `<tr><td style="padding:6px 0;border-bottom:1px solid #f0f0f0">${izq}</td><td style="padding:6px 0;border-bottom:1px solid #f0f0f0;text-align:right;font-weight:600">${der}</td></tr>`;
const tabla = (filas: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${filas}</table>`;

export function esLunesEnBogota(ahora = new Date()) {
  if (process.env.RESUMEN_SEMANAL_SIEMPRE === "1") return true; // solo pruebas
  return ahora.toLocaleDateString("en-US", { weekday: "long", timeZone: "America/Bogota" }) === "Monday";
}

/** Correo semanal: a cada abogado con sus procesos que se movieron; a cada admin, el resumen del bufete. */
export async function enviarResumenesSemanales(db: SupabaseClient): Promise<{ enviados: number; error?: string }> {
  if (!correoConfigurado()) return { enviados: 0, error: "Falta RESEND_API_KEY" };
  const base = urlApp();
  const haceUnaSemana = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const hace30dias = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);

  const [{ data: usuarios }, { data: procesos }, { data: nuevas }] = await Promise.all([
    todasLasFilas((desde, hasta) =>
      db.from("usuarios").select("id, organizacion_id, nombre, email, rol, recibir_correos").order("id").range(desde, hasta)
    ),
    todasLasFilas((desde, hasta) =>
      db
        .from("procesos")
        .select("id, organizacion_id, alias, radicado, despacho, responsable_id, estado_consulta, fecha_ultima_actuacion")
        .eq("archivado", false)
        .order("id")
        .range(desde, hasta)
    ),
    todasLasFilas((desde, hasta) =>
      db.from("actuaciones").select("proceso_id").eq("es_nueva", true).gte("creada_en", haceUnaSemana).order("id").range(desde, hasta)
    ),
  ]);

  const porProceso = new Map<string, number>();
  for (const a of nuevas ?? []) porProceso.set(a.proceso_id, (porProceso.get(a.proceso_id) ?? 0) + 1);
  const listaProcesos = (procesos ?? []) as ProcesoMin[];
  const correos: Correo[] = [];

  for (const u of ((usuarios ?? []) as UsuarioMin[]).filter((x) => x.recibir_correos)) {
    const delBufete = listaProcesos.filter((p) => p.organizacion_id === u.organizacion_id);
    if (delBufete.length === 0) continue;
    const mios = delBufete.filter((p) => p.responsable_id === u.id && porProceso.has(p.id));
    const primerNombre = u.nombre.split(" ")[0];

    // Sección personal (todos)
    const personal =
      mios.length > 0
        ? `<p style="margin:0 0 8px"><strong>Tus procesos con movimiento esta semana</strong></p>` +
          tabla(
            mios
              .sort((a, b) => (porProceso.get(b.id) ?? 0) - (porProceso.get(a.id) ?? 0))
              .map((p) =>
                fila(
                  `<a href="${base}/app/procesos/${p.id}" style="color:#1e2a4a">${esc(nombreDe(p))}</a>`,
                  `${porProceso.get(p.id)} ${porProceso.get(p.id) === 1 ? "actuación" : "actuaciones"}`
                )
              )
              .join("")
          )
        : `<p style="margin:0">Tus procesos no tuvieron actuaciones nuevas esta semana.</p>`;

    let general = "";
    if (u.rol === "admin") {
      const conMovimiento = delBufete.filter((p) => porProceso.has(p.id));
      const totalNuevas = conMovimiento.reduce((s, p) => s + (porProceso.get(p.id) ?? 0), 0);
      const quietos = delBufete.filter((p) => p.fecha_ultima_actuacion && p.fecha_ultima_actuacion < hace30dias);
      const noConsultados = delBufete.filter((p) => p.estado_consulta === "error");
      const sinResponsable = delBufete.filter((p) => !p.responsable_id);
      const companeros = ((usuarios ?? []) as UsuarioMin[]).filter((x) => x.organizacion_id === u.organizacion_id);
      const porAbogado = companeros
        .map((c) => ({ c, n: conMovimiento.filter((p) => p.responsable_id === c.id).length }))
        .filter((x) => x.n > 0);

      general =
        `<p style="margin:24px 0 8px"><strong>Resumen del bufete</strong></p>` +
        tabla(
          fila("Procesos vigilados", String(delBufete.length)) +
            fila("Actuaciones nuevas en la semana", String(totalNuevas)) +
            fila("Procesos con movimiento", String(conMovimiento.length)) +
            fila("Sin movimiento hace más de 30 días", String(quietos.length)) +
            fila("No consultados en la última revisión", String(noConsultados.length)) +
            fila("Sin responsable asignado", String(sinResponsable.length))
        ) +
        (porAbogado.length > 0
          ? `<p style="margin:20px 0 8px"><strong>Movimiento por abogado</strong></p>` +
            tabla(porAbogado.map((x) => fila(esc(x.c.nombre), `${x.n} ${x.n === 1 ? "proceso" : "procesos"}`)).join(""))
          : "") +
        (quietos.length > 0
          ? `<p style="margin:20px 0 8px"><strong>Llevan más de 30 días quietos</strong></p><ul style="padding-left:18px;margin:0;font-size:14px">` +
            quietos
              .sort((a, b) => (a.fecha_ultima_actuacion ?? "").localeCompare(b.fecha_ultima_actuacion ?? ""))
              .slice(0, 5)
              .map((p) => `<li><a href="${base}/app/procesos/${p.id}" style="color:#1e2a4a">${esc(nombreDe(p))}</a></li>`)
              .join("") +
            `</ul>${quietos.length > 5 ? `<p style="font-size:13px;color:#6b7280">y ${quietos.length - 5} más.</p>` : ""}`
          : "");
    }

    // Abogados sin movimiento y sin rol admin: no se les manda correo vacío
    if (u.rol !== "admin" && mios.length === 0) continue;

    correos.push({
      para: u.email,
      asunto: u.rol === "admin" ? "Walaw · Resumen semanal de tu bufete" : `Walaw · Tu semana: ${mios.length} ${mios.length === 1 ? "proceso" : "procesos"} con movimiento`,
      html: plantillaCorreo(
        `Tu semana en Walaw, ${primerNombre}`,
        personal +
          general +
          `<p style="margin:24px 0 0"><a href="${base}/app" style="background:#1e2a4a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Abrir Walaw</a></p>
           <p style="font-size:12px;color:#6b7280;margin-top:20px">Llega cada lunes. <a href="${base}/app/ajustes" style="color:#6b7280">Desactivar correos</a>.</p>`
      ),
    });
  }

  if (correos.length === 0) return { enviados: 0 };
  const r = await enviarCorreosEnLote(correos);
  return { enviados: r.enviados, error: r.error };
}
