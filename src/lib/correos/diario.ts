import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { correoConfigurado, enviarCorreosEnLote, esc, plantillaCorreo, type Correo } from "@/lib/correo";
import { fechaCorta, radicadoLegible, titulo } from "@/lib/formato";
import { todasLasFilas } from "@/lib/supabase/paginar";
import { fechaBogota, organizacionActiva } from "@/lib/suscripcion";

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

/** Proceso que la Rama no dejó consultar hoy: el abogado debe revisarlo a mano. */
export type ProcesoNoConsultado = NonNullable<Fila["proceso"]> & { error_consulta: string | null };

/** Término publicado por el despacho que vence hoy o mañana (no lo calcula Walaw). */
export type TerminoProximo = NonNullable<Fila["proceso"]> & { actuacion: string; fin: string; vence: "hoy" | "mañana" };

export function construirCorreoDiario(
  nombre: string,
  email: string,
  grupos: GrupoProceso[],
  base = urlApp(),
  noConsultados: ProcesoNoConsultado[] = [],
  terminos: TerminoProximo[] = []
): Correo {
  const total = grupos.reduce((s, g) => s + g.actuaciones.length, 0);
  const n = noConsultados.length;
  const k = terminos.length;
  const asunto =
    grupos.length === 0 && n === 0
      ? `Walaw · ${k === 1 ? "1 término vence" : `${k} términos vencen`} hoy o mañana`
      : grupos.length === 0
      ? `Walaw · Hoy no pudimos consultar ${n === 1 ? "1 de tus procesos" : `${n} de tus procesos`}`
      : grupos.length === 1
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

  // Sin esto, un día en que la Rama no responde el abogado no recibe nada y cree que no pasó nada
  const seccionNoConsultados =
    n === 0
      ? ""
      : `<div style="border:1px solid #fcd34d;background:#fffbeb;border-radius:10px;padding:14px 16px;margin:16px 0 0">
        <p style="margin:0 0 8px;font-weight:600;color:#92400e">${n === 1 ? "Este proceso no se pudo consultar hoy" : `Estos ${n} procesos no se pudieron consultar hoy`}</p>
        <p style="margin:0 0 10px;font-size:13px;color:#92400e">La Rama Judicial no respondió. Walaw lo reintentará mañana; mientras tanto, revísalos directamente en la Consulta de Procesos.</p>
        <ul style="padding-left:18px;margin:0">${noConsultados
          .map(
            (p) =>
              `<li style="margin:0 0 6px"><a href="${base}/app/procesos/${p.id}" style="color:#1e2a4a;font-weight:600">${esc(p.alias || titulo(p.despacho) || radicadoLegible(p.radicado))}</a>${
                p.alias || p.despacho ? `<span style="color:#6b7280;font-family:monospace;font-size:12px"> ${esc(radicadoLegible(p.radicado))}</span>` : ""
              }</li>`
          )
          .join("")}</ul>
      </div>`;

  const seccionTerminos =
    k === 0
      ? ""
      : `<div style="border:1px solid #bfdbfe;background:#eff6ff;border-radius:10px;padding:14px 16px;margin:16px 0 0">
        <p style="margin:0 0 8px;font-weight:600;color:#1e3a8a">${k === 1 ? "Un término vence hoy o mañana" : `${k} términos vencen hoy o mañana`}</p>
        <ul style="padding-left:18px;margin:0">${terminos
          .map(
            (t) =>
              `<li style="margin:0 0 6px"><a href="${base}/app/procesos/${t.id}" style="color:#1e2a4a;font-weight:600">${esc(t.alias || titulo(t.despacho) || radicadoLegible(t.radicado))}</a><br>
              <span style="color:#374151">${esc(t.actuacion)}</span> · <strong>vence ${t.vence}</strong> (${esc(fechaCorta(t.fin))})</li>`
          )
          .join("")}</ul>
        <p style="margin:8px 0 0;font-size:12px;color:#1e3a8a">Fechas tal como las publicó el despacho en la Consulta de Procesos. Verifícalas en el expediente.</p>
      </div>`;

  const saludo =
    grupos.length > 0
      ? `<p style="line-height:1.5;margin:0 0 16px">Hubo movimiento en ${grupos.length === 1 ? "uno de tus procesos" : `${grupos.length} de tus procesos`}:</p>`
      : n > 0
        ? `<p style="line-height:1.5;margin:0">Hoy no tenemos actuaciones nuevas para mostrarte, pero hay procesos que no pudimos revisar:</p>`
        : `<p style="line-height:1.5;margin:0">Hoy no hay actuaciones nuevas en tus procesos. Te recordamos estos términos:</p>`;

  const html = plantillaCorreo(
    `Buenos días, ${nombre.split(" ")[0]}`,
    saludo +
      `${bloques}${seccionTerminos}${seccionNoConsultados}
     <p style="font-size:12px;color:#6b7280;margin-top:20px">Recibes este correo porque tienes activado el resumen diario.
     <a href="${base}/app/ajustes" style="color:#6b7280">Desactivarlo</a>.</p>`
  );

  const texto = [
    grupos.length > 0 ? `Buenos días, ${nombre}. Hubo movimiento en tus procesos:` : `Buenos días, ${nombre}.`,
    ...grupos.flatMap((g) => [
      "",
      `${g.proceso.alias || titulo(g.proceso.despacho)} (${radicadoLegible(g.proceso.radicado)})`,
      ...g.actuaciones.map((a) => `- ${fechaCorta(a.fecha)}: ${a.actuacion}${a.anotacion ? ` — ${a.anotacion}` : ""}`),
      `${base}/app/procesos/${g.proceso.id}`,
    ]),
    ...(k > 0
      ? [
          "",
          "TÉRMINOS QUE VENCEN HOY O MAÑANA (según publicó el despacho; verifícalos en el expediente):",
          ...terminos.map((t) => `- ${t.alias || titulo(t.despacho) || radicadoLegible(t.radicado)}: ${t.actuacion}, vence ${t.vence} (${fechaCorta(t.fin)}) ${base}/app/procesos/${t.id}`),
        ]
      : []),
    ...(n > 0
      ? [
          "",
          `NO SE PUDIERON CONSULTAR HOY (la Rama Judicial no respondió; revísalos directamente):`,
          ...noConsultados.map((p) => `- ${p.alias || titulo(p.despacho) || "Proceso"} (${radicadoLegible(p.radicado)}): ${base}/app/procesos/${p.id}`),
        ]
      : []),
  ].join("\n");

  return { para: email, asunto, html, texto };
}

/**
 * Envía a cada abogado UN correo con sus avisos aún no enviados (últimas 48 h) y con los procesos
 * que hoy no se pudieron consultar. Si no hay ni lo uno ni lo otro, no se envía nada.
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
  // Procesos que quedaron "No consultado" (la Rama no respondió): van al responsable o, si no tiene, a los admins
  // y términos publicados por el despacho que vencen hoy o mañana
  const [fallidosPor, terminosPor] = await Promise.all([procesosNoConsultadosPorUsuario(db), terminosProximosPorUsuario(db)]);
  for (const [, f] of [...fallidosPor, ...terminosPor]) {
    if (!porUsuario.has(f.u.id)) porUsuario.set(f.u.id, { u: f.u, ids: [], procesos: new Map() });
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
      })),
      urlApp(),
      fallidosPor.get(e.u.id)?.elementos ?? [],
      (terminosPor.get(e.u.id)?.elementos ?? []).sort((a, b) => a.fin.localeCompare(b.fin))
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

type Destinatario = NonNullable<Fila["usuario"]>;
type OrgSuscripcion = Parameters<typeof organizacionActiva>[0];
type ConDestino = { organizacion_id: string; responsable_id: string | null; organizacion: OrgSuscripcion | null };

/**
 * Agrupa por persona los elementos de procesos de bufetes ACTIVOS: van al responsable del proceso o, si
 * no tiene, a los administradores del bufete. Solo a quien tiene activados los correos.
 */
async function porDestinatario<T extends ConDestino, R>(db: SupabaseClient, elementos: T[], convertir: (e: T) => R) {
  const resultado = new Map<string, { u: Destinatario; elementos: R[] }>();
  const activos = elementos.filter((e) => e.organizacion && organizacionActiva(e.organizacion));
  if (activos.length === 0) return resultado;
  const orgs = [...new Set(activos.map((e) => e.organizacion_id))];
  const { data: personas } = await todasLasFilas((desde, hasta) =>
    db
      .from("usuarios")
      .select("id, organizacion_id, nombre, email, rol, recibir_correos")
      .in("organizacion_id", orgs)
      .order("id")
      .range(desde, hasta)
  );
  const lista = personas as (Destinatario & { organizacion_id: string; rol: string })[];
  for (const e of activos) {
    const para = e.responsable_id
      ? lista.filter((u) => u.id === e.responsable_id)
      : lista.filter((u) => u.organizacion_id === e.organizacion_id && u.rol === "admin");
    for (const u of para) {
      if (!u.recibir_correos) continue;
      const entrada = resultado.get(u.id) ?? { u, elementos: [] };
      entrada.elementos.push(convertir(e));
      resultado.set(u.id, entrada);
    }
  }
  return resultado;
}

const SUSCRIPCION = "organizacion:organizaciones(estado_suscripcion, suscripcion_hasta, fecha_fin_prueba)";

/** Por cada persona, los procesos que hoy no se pudieron consultar. */
async function procesosNoConsultadosPorUsuario(db: SupabaseClient) {
  const { data } = await todasLasFilas((desde, hasta) =>
    db
      .from("procesos")
      .select(`id, organizacion_id, alias, radicado, despacho, responsable_id, error_consulta, ${SUSCRIPCION}`)
      .eq("estado_consulta", "error")
      .eq("archivado", false)
      .order("id")
      .range(desde, hasta)
  );
  type Fallido = ProcesoNoConsultado & ConDestino;
  return porDestinatario(db, data as unknown as Fallido[], (p): ProcesoNoConsultado => ({
    id: p.id,
    alias: p.alias,
    radicado: p.radicado,
    despacho: p.despacho,
    error_consulta: p.error_consulta,
  }));
}

/** Por cada persona, los términos publicados por el despacho que vencen hoy o mañana (hora de Colombia). */
async function terminosProximosPorUsuario(db: SupabaseClient, ahora = new Date()) {
  const hoy = fechaBogota(ahora);
  const manana = fechaBogota(new Date(Date.parse(`${hoy}T12:00:00-05:00`) + 86_400_000));
  const { data } = await todasLasFilas((desde, hasta) =>
    db
      .from("actuaciones")
      .select(
        `id, actuacion, fecha_inicio_termino, fecha_fin_termino, proceso:procesos!inner(id, organizacion_id, alias, radicado, despacho, responsable_id, archivado, ${SUSCRIPCION})`
      )
      .gte("fecha_fin_termino", hoy)
      .lte("fecha_fin_termino", manana)
      .not("fecha_inicio_termino", "is", null)
      .eq("proceso.archivado", false)
      .order("id")
      .range(desde, hasta)
  );
  type ActuacionConTermino = {
    actuacion: string;
    fecha_inicio_termino: string;
    fecha_fin_termino: string;
    proceso: NonNullable<Fila["proceso"]> & ConDestino;
  };
  // Si inicia y finaliza el mismo día (p. ej. una fijación en estado) no es un término que haya que recordar
  const filas = (data as unknown as ActuacionConTermino[]).filter((a) => a.fecha_inicio_termino !== a.fecha_fin_termino);
  return porDestinatario(
    db,
    filas.map((a) => ({ ...a, organizacion_id: a.proceso.organizacion_id, responsable_id: a.proceso.responsable_id, organizacion: a.proceso.organizacion })),
    (a): TerminoProximo => ({
      id: a.proceso.id,
      alias: a.proceso.alias,
      radicado: a.proceso.radicado,
      despacho: a.proceso.despacho,
      actuacion: a.actuacion,
      fin: a.fecha_fin_termino,
      vence: a.fecha_fin_termino === hoy ? "hoy" : "mañana",
    })
  );
}
