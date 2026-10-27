import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { correoConfigurado, enviarCorreosEnLote, esc, plantillaCorreo, type Correo } from "@/lib/correo";
import { fechaCorta, radicadoLegible, titulo } from "@/lib/formato";
import { todasLasFilas } from "@/lib/supabase/paginar";

export function urlApp() {
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

type Fila = {
  id: string;
  usuario: { id: string; nombre: string; email: string; recibir_correos: boolean } | null;
  proceso: { id: string; alias: string | null; radicado: string; despacho: string | null } | null;
  actuacion: { fecha: string | null; actuacion: string; anotacion: string | null } | null;
};

type GrupoProceso = {
  proceso: NonNullable<Fila["proceso"]>;
  actuaciones: NonNullable<Fila["actuacion"]>[];
};

export function construirCorreoDiario(nombre: string, email: string, grupos: GrupoProceso[], base = urlApp()): Correo {
  const total = grupos.reduce((s, g) => s + g.actuaciones.length, 0);
  const asunto =
    grupos.length === 1
      ? `${total === 1 ? "Nueva actuación" : `${total} actuaciones nuevas`} en ${grupos[0].proceso.alias || radicadoLegible(grupos[0].proceso.radicado)}`
      : `${total} actuaciones nuevas en ${grupos.length} de tus procesos`;

  const bloques = grupos
    .map((g) => {
      const nombreProceso = g.proceso.alias || titulo(g.proceso.despacho) || "Proceso";
      const items = g.actuaciones
        .map(
          (a) => `<li style="margin:0 0 8px">
            <span style="color:#6b7280;font-size:12px">${esc(fechaCorta(a.fecha))}</span><br>
            <strong>${esc(a.actuacion)}</strong>${a.anotacion ? `<br><span style="color:#4b5563">${esc(a.anotacion)}</span>` : ""}
          </li>`
        )
        .join("");
      return `<div style="border:1px solid #e5e7eb;border-radius:10px;padding:14px 16px;margin:0 0 14px">
        <a href="${base}/app/procesos/${g.proceso.id}" style="color:#1e2a4a;font-weight:600;font-size:15px;text-decoration:none">${esc(nombreProceso)}</a>
        <div style="color:#6b7280;font-family:monospace;font-size:12px;margin:2px 0 10px">${esc(radicadoLegible(g.proceso.radicado))}</div>
        <ul style="padding-left:18px;margin:0">${items}</ul>
        <a href="${base}/app/procesos/${g.proceso.id}" style="font-size:13px;color:#1e2a4a">Ver el proceso →</a>
      </div>`;
    })
    .join("");

  const html = plantillaCorreo(
    `Buenos días, ${nombre.split(" ")[0]}`,
    `<p style="line-height:1.5;margin:0 0 16px">Hubo movimiento en ${grupos.length === 1 ? "uno de tus procesos" : `${grupos.length} de tus procesos`}:</p>
     ${bloques}
     <p style="font-size:12px;color:#6b7280;margin-top:20px">Recibes este correo porque tienes activado el resumen diario.
     <a href="${base}/app/ajustes" style="color:#6b7280">Desactivarlo</a>.</p>`
  );

  const texto = [
    `Buenos días, ${nombre}. Hubo movimiento en tus procesos:`,
    ...grupos.flatMap((g) => [
      "",
      `${g.proceso.alias || titulo(g.proceso.despacho)} (${radicadoLegible(g.proceso.radicado)})`,
      ...g.actuaciones.map((a) => `- ${fechaCorta(a.fecha)}: ${a.actuacion}${a.anotacion ? ` — ${a.anotacion}` : ""}`),
      `${base}/app/procesos/${g.proceso.id}`,
    ]),
  ].join("\n");

  return { para: email, asunto, html, texto };
}

/**
 * Envía a cada abogado UN correo con sus avisos aún no enviados (últimas 48 h).
 * Si nadie tuvo cambios, no se envía nada.
 */
export async function enviarCorreosDiarios(db: SupabaseClient): Promise<{ enviados: number; avisos: number; error?: string }> {
  if (!correoConfigurado()) return { enviados: 0, avisos: 0, error: "Falta RESEND_API_KEY: no se envían correos" };

  const desde = new Date(Date.now() - 48 * 3600_000).toISOString();
  const { data, error } = await todasLasFilas((inicio, fin) =>
    db
      .from("notificaciones")
      .select(
        "id, usuario:usuarios(id, nombre, email, recibir_correos), proceso:procesos(id, alias, radicado, despacho), actuacion:actuaciones(fecha, actuacion, anotacion)"
      )
      .eq("enviada_email", false)
      .gte("creada_en", desde)
      .order("creada_en")
      .order("id")
      .range(inicio, fin)
  );
  if (error) return { enviados: 0, avisos: 0, error: error.message };

  // Agrupar: usuario → proceso → actuaciones
  const porUsuario = new Map<string, { u: NonNullable<Fila["usuario"]>; ids: string[]; procesos: Map<string, GrupoProceso> }>();
  for (const f of (data ?? []) as unknown as Fila[]) {
    if (!f.usuario?.recibir_correos || !f.proceso || !f.actuacion) continue;
    let entrada = porUsuario.get(f.usuario.id);
    if (!entrada) porUsuario.set(f.usuario.id, (entrada = { u: f.usuario, ids: [], procesos: new Map() }));
    entrada.ids.push(f.id);
    let g = entrada.procesos.get(f.proceso.id);
    if (!g) entrada.procesos.set(f.proceso.id, (g = { proceso: f.proceso, actuaciones: [] }));
    g.actuaciones.push(f.actuacion);
  }
  if (porUsuario.size === 0) return { enviados: 0, avisos: 0 };

  const entradas = [...porUsuario.values()];
  const correos = entradas.map((e) =>
    construirCorreoDiario(
      e.u.nombre,
      e.u.email,
      [...e.procesos.values()].map((g) => ({
        ...g,
        actuaciones: g.actuaciones.sort((a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? "")),
      }))
    )
  );

  const r = await enviarCorreosEnLote(correos);
  // Marcar como enviados solo los de los correos que sí salieron (van en orden)
  const idsEnviados = entradas.slice(0, r.enviados).flatMap((e) => e.ids);
  for (let i = 0; i < idsEnviados.length; i += 500) {
    await db.from("notificaciones").update({ enviada_email: true }).in("id", idsEnviados.slice(i, i + 500));
  }
  return { enviados: r.enviados, avisos: idsEnviados.length, error: r.error };
}
