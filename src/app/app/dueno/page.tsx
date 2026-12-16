import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BotonConfirmar } from "@/app/app/procesos/[id]/cliente";
import { Encabezado } from "@/components/app/encabezado";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Organizacion, SolicitudLlamada } from "@/lib/db/tipos";
import { esDueno } from "@/lib/dueno";
import { pushConfigurado } from "@/lib/push";
import { type FilaEjecucion, type ResumenDia, resumirRobot } from "@/lib/estado-robot";
import { fechaCorta, fechaHora } from "@/lib/formato";
import { HORARIOS_LLAMADA } from "@/lib/llamadas";
import { diasDePrueba, diasDeSuscripcion, fechaBogota, obtenerSesion, organizacionActiva } from "@/lib/sesion";
import { mensualDe, pesos } from "@/lib/planes";
import { createAdminClient } from "@/lib/supabase/admin";
import { todasLasFilas } from "@/lib/supabase/paginar";
import { cn } from "@/lib/utils";

import { GeneradorLlaves } from "./generador-llaves";
import { activarPlan, activarSinVencimiento, extenderPrueba, marcarLlamada, registrarPago, suspender } from "./acciones";

export const metadata: Metadata = { title: "Panel del dueño" };
export const dynamic = "force-dynamic";

const NOMBRE_PLAN: Record<string, string> = { prueba: "Prueba", basico: "Básico", profesional: "Profesional", firma: "Firma" };
const SELECT = "h-9 rounded-md border bg-transparent px-2 text-sm";

function Estado({ org }: { org: Organizacion }) {
  const activa = organizacionActiva(org);
  let texto: string;
  if (org.estado_suscripcion === "prueba") {
    const dias = diasDePrueba(org);
    texto = dias > 0 ? `Prueba · ${dias} ${dias === 1 ? "día" : "días"}` : "Prueba vencida";
  } else if (org.estado_suscripcion === "activa") {
    const dias = diasDeSuscripcion(org);
    texto =
      dias === null
        ? `${NOMBRE_PLAN[org.plan]} · sin vencimiento`
        : dias > 0
          ? `${NOMBRE_PLAN[org.plan]} · hasta ${fechaCorta(org.suscripcion_hasta)}`
          : `${NOMBRE_PLAN[org.plan]} · venció ${fechaCorta(org.suscripcion_hasta)}`;
  } else {
    texto = "Suspendido";
  }
  return (
    <span
      className={
        activa
          ? "rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-100"
          : "rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800 dark:bg-red-950 dark:text-red-100"
      }
    >
      {texto}
    </span>
  );
}

const ESTADO_ROBOT: Record<ResumenDia["estado"], { texto: string; clase: string }> = {
  completo: { texto: "Completo", clase: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-100" },
  pendiente: { texto: "En curso / pendiente", clase: "bg-sky-50 text-sky-800 dark:bg-sky-950 dark:text-sky-100" },
  sin_cerrar: { texto: "Sin cerrar (no salieron correos)", clase: "bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100" },
  no_corrio: { texto: "No corrió", clase: "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-100" },
};

const ESTADO_TARDE: Record<ResumenDia["tarde"]["estado"], { texto: string; clase: string }> = {
  completa: { texto: "Completa", clase: ESTADO_ROBOT.completo.clase },
  pendiente: { texto: "En curso / pendiente", clase: ESTADO_ROBOT.pendiente.clase },
  sin_cerrar: { texto: "Sin cerrar", clase: ESTADO_ROBOT.sin_cerrar.clase },
  no_corrio: { texto: "No corrió", clase: ESTADO_ROBOT.no_corrio.clase },
};

const hora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" }) : "—";

/** Lo que hizo el robot cada día de la última semana: madrugada (con correos) y tarde (solo avisos). */
function EstadoRobot({ dias, noConsultados }: { dias: ResumenDia[]; noConsultados: number }) {
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle className="text-base">Robot: revisión de la madrugada y de la tarde (últimos 7 días)</CardTitle>
        <CardDescription>
          Ahora mismo hay <strong>{noConsultados}</strong> {noConsultados === 1 ? "proceso" : "procesos"} “No consultado” en todos los
          bufetes.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y text-sm">
          {dias.map((d) => (
            <li key={d.dia} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <span className="w-24 font-medium">{fechaCorta(d.dia)}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ESTADO_ROBOT[d.estado].clase}`}>{ESTADO_ROBOT[d.estado].texto}</span>
              {d.consultas > 0 && (
                <span className="text-muted-foreground">
                  {hora(d.inicio)}–{hora(d.fin)} · {d.consultas} consultas
                  {d.errores > 0 && ` · ${d.errores} con error`} · {d.nuevas} nuevas · {d.correos} correos
                </span>
              )}
              {d.errorCorreo && (
                <span className="text-xs font-medium text-red-700 dark:text-red-300">Error al enviar correos: revisa Resend</span>
              )}
              <span className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 pl-0 sm:pl-[6.75rem]" data-revision="tarde">
                <span className="text-xs text-muted-foreground">Tarde:</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ESTADO_TARDE[d.tarde.estado].clase}`}>
                  {ESTADO_TARDE[d.tarde.estado].texto}
                </span>
                {d.tarde.consultas > 0 && (
                  <span className="text-muted-foreground">
                    {d.tarde.fin ? `hasta ${hora(d.tarde.fin)} · ` : ""}
                    {d.tarde.consultas} consultas
                    {d.tarde.errores > 0 && ` · ${d.tarde.errores} con error`} · {d.tarde.nuevas} nuevas
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export default async function PanelDuenoPage() {
  const { email } = await obtenerSesion();
  // Para cualquier otra persona esta página no existe
  if (!esDueno(email)) notFound();

  const db = createAdminClient();
  const hoy = fechaBogota();
  const hace6 = new Date(Date.parse(`${hoy}T12:00:00Z`) - 6 * 86_400_000).toISOString().slice(0, 10);
  const horaHoy = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "America/Bogota" }));
  const [{ data: ejecuciones }, { count: noConsultados }] = await Promise.all([
    todasLasFilas((desde, hasta) =>
      db
        .from("robot_ejecuciones")
        .select("dia, eslabon, inicio, fin, procesados, nuevas, errores, nota, turno")
        .gte("dia", hace6)
        .order("id")
        .range(desde, hasta)
    ),
    db.from("procesos").select("id", { count: "exact", head: true }).eq("estado_consulta", "error").eq("archivado", false),
  ]);
  const [{ data: bufetes }, { data: admins }, { data: procesos }, { data: demos }, { data: llamadasData }] = await Promise.all([
    todasLasFilas((desde, hasta) => db.from("organizaciones").select("*").order("creada_en", { ascending: false }).order("id").range(desde, hasta)),
    todasLasFilas((desde, hasta) =>
      db.from("usuarios").select("organizacion_id, nombre, email, rol").order("id").range(desde, hasta)
    ),
    todasLasFilas((desde, hasta) =>
      db.from("procesos").select("organizacion_id").eq("archivado", false).order("id").range(desde, hasta)
    ),
    db.from("solicitudes_demo").select("*").order("creada_en", { ascending: false }).limit(30),
    // Si la migración 011 aún no llegó, la consulta falla y la sección queda vacía
    db.from("solicitudes_llamada").select("*, organizacion:organizaciones(nombre)").order("creada_en", { ascending: false }).limit(50),
  ]);
  const { data: pagosData } = await todasLasFilas<{ id: string; organizacion_id: string; monto: number; meses: number; medio: string; plan: string | null; referencia: string | null; vence_hasta: string | null; creado_en: string }>(
    (desde, hasta) => db.from("pagos").select("id, organizacion_id, monto, meses, medio, plan, referencia, vence_hasta, creado_en").order("creado_en", { ascending: false }).order("id").range(desde, hasta)
  );
  const llamadas = (llamadasData ?? []) as (SolicitudLlamada & { organizacion: { nombre: string } | null })[];
  const llamadasPendientes = llamadas.filter((l) => !l.atendida_en).length;

  const procesosPor = new Map<string, number>();
  for (const p of procesos) procesosPor.set(p.organizacion_id, (procesosPor.get(p.organizacion_id) ?? 0) + 1);
  const equipoPor = new Map<string, { nombre: string; email: string; rol: string }[]>();
  for (const u of admins) equipoPor.set(u.organizacion_id, [...(equipoPor.get(u.organizacion_id) ?? []), u]);
  const lista = bufetes as Organizacion[];
  const activos = lista.filter((o) => organizacionActiva(o)).length;
  const ultimoPago = new Map<string, (typeof pagosData)[number]>();
  for (const p of pagosData) if (!ultimoPago.has(p.organizacion_id)) ultimoPago.set(p.organizacion_id, p);
  // Ingreso mensual recurrente (MRR): suma del precio del plan de cada bufete pagado y vigente (sin contar pruebas ni cortesías sin vencimiento)
  const mrr = lista
    .filter((o) => o.estado_suscripcion === "activa" && o.suscripcion_hasta && o.suscripcion_hasta >= hoy)
    .reduce((t, o) => t + mensualDe(o.plan), 0);
  const enPrueba = lista.filter((o) => o.estado_suscripcion === "prueba" && organizacionActiva(o)).length;
  const vencidos = lista.filter((o) => !organizacionActiva(o)).length;
  const nombrePor = new Map(lista.map((o) => [o.id, o.nombre]));
  const MEDIO_NOMBRE: Record<string, string> = { transferencia: "Transferencia", nequi: "Nequi", daviplata: "Daviplata", wompi: "Wompi", pse: "PSE", efectivo: "Efectivo", otro: "Otro" };

  return (
    <>
      <Encabezado
        titulo="Panel del dueño"
        descripcion={`${lista.length} ${lista.length === 1 ? "bufete" : "bufetes"} · ${activos} con vigilancia activa · solo tú ves esta página`}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { etiqueta: "Bufetes con plan al día", valor: String(lista.filter((o) => o.estado_suscripcion === "activa" && organizacionActiva(o)).length) },
          { etiqueta: "En prueba", valor: String(enPrueba) },
          { etiqueta: "Vencidos o suspendidos", valor: String(vencidos) },
          { etiqueta: "Ingreso mensual (bufetes al día)", valor: pesos(mrr) },
        ].map((k) => (
          <div key={k.etiqueta} className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">{k.etiqueta}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{k.valor}</p>
          </div>
        ))}
      </div>

      <EstadoRobot dias={resumirRobot(ejecuciones as FilaEjecucion[], hoy, horaHoy)} noConsultados={noConsultados ?? 0} />


      {!pushConfigurado() && (

        <Card className="mb-6">

          <CardHeader>

            <CardTitle className="text-base">Notificaciones en el celular: falta configurarlas</CardTitle>

            <CardDescription>

              Genera las dos llaves aquí (se crean en tu navegador, nadie más las ve) y pégalas en Vercel. Hasta entonces la opción no

              aparece en Ajustes.

            </CardDescription>

          </CardHeader>

          <CardContent>

            <GeneradorLlaves />

          </CardContent>

        </Card>

      )}

      <h2 className="mb-3 text-lg font-semibold tracking-tight">Bufetes</h2>
      <div className="grid gap-4">
        {lista.map((org) => {
          const equipo = equipoPor.get(org.id) ?? [];
          const admin = equipo.find((u) => u.rol === "admin");
          return (
            <Card key={org.id} role="group" aria-label={org.nombre}>
              <CardHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-base">{org.nombre}</CardTitle>
                  <Estado org={org} />
                </div>
                <CardDescription>
                  {admin ? `${admin.nombre} · ${admin.email}` : "Sin administrador"} · {procesosPor.get(org.id) ?? 0} procesos ·{" "}
                  {equipo.length} {equipo.length === 1 ? "usuario" : "usuarios"} · creado {fechaCorta(org.creada_en)}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3">
                <form action={activarPlan} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="id" value={org.id} />
                  <label className="text-sm" htmlFor={`plan-${org.id}`}>
                    Pagó
                  </label>
                  <select id={`plan-${org.id}`} name="plan" className={SELECT} defaultValue={org.plan === "prueba" ? "profesional" : org.plan}>
                    <option value="basico">Básico</option>
                    <option value="profesional">Profesional</option>
                    <option value="firma">Firma</option>
                  </select>
                  <label className="sr-only" htmlFor={`meses-${org.id}`}>
                    Meses
                  </label>
                  <select id={`meses-${org.id}`} name="meses" className={SELECT} defaultValue="1">
                    <option value="1">1 mes</option>
                    <option value="3">3 meses</option>
                    <option value="6">6 meses</option>
                    <option value="12">12 meses</option>
                  </select>
                  <Button size="sm">{org.estado_suscripcion === "activa" ? "Renovar" : "Activar"}</Button>
                </form>
                <div className="flex flex-wrap gap-2">
                  <form action={extenderPrueba}>
                    <input type="hidden" name="id" value={org.id} />
                    <input type="hidden" name="dias" value="15" />
                    <Button size="sm" variant="outline">
                      +15 días de prueba
                    </Button>
                  </form>
                  <form action={activarSinVencimiento}>
                    <input type="hidden" name="id" value={org.id} />
                    <input type="hidden" name="plan" value="firma" />
                    <BotonConfirmar size="sm" variant="outline" mensaje={`¿Dejar "${org.nombre}" activo sin fecha de vencimiento?`}>
                      Activo sin vencimiento
                    </BotonConfirmar>
                  </form>
                  {organizacionActiva(org) && (
                    <form action={suspender}>
                      <input type="hidden" name="id" value={org.id} />
                      <BotonConfirmar
                        size="sm"
                        variant="outline"
                        mensaje={`¿Suspender "${org.nombre}"? Walaw dejará de vigilar sus procesos (sus datos no se borran).`}
                      >
                        Suspender
                      </BotonConfirmar>
                    </form>
                  )}
                </div>
                <details className="rounded-md border bg-muted/30 px-3 py-2">
                  <summary className="cursor-pointer text-sm font-medium">
                    Registrar pago
                    {ultimoPago.get(org.id) && (
                      <span className="ml-2 font-normal text-muted-foreground">
                        · último: {pesos(Number(ultimoPago.get(org.id)!.monto))} el {fechaCorta(ultimoPago.get(org.id)!.creado_en)}
                      </span>
                    )}
                  </summary>
                  <form action={registrarPago} className="mt-2 flex flex-wrap items-end gap-2">
                    <input type="hidden" name="id" value={org.id} />
                    <div className="grid gap-1">
                      <label className="text-xs text-muted-foreground" htmlFor={`pago-plan-${org.id}`}>Plan</label>
                      <select id={`pago-plan-${org.id}`} name="plan" className={SELECT} defaultValue={org.plan === "prueba" ? "profesional" : org.plan}>
                        <option value="basico">Básico</option>
                        <option value="profesional">Profesional</option>
                        <option value="firma">Firma</option>
                      </select>
                    </div>
                    <div className="grid gap-1">
                      <label className="text-xs text-muted-foreground" htmlFor={`pago-monto-${org.id}`}>Monto ($)</label>
                      <input id={`pago-monto-${org.id}`} name="monto" type="number" min="0" step="1000" required className={cn(SELECT, "w-32")} />
                    </div>
                    <div className="grid gap-1">
                      <label className="text-xs text-muted-foreground" htmlFor={`pago-meses-${org.id}`}>Meses pagados</label>
                      <select id={`pago-meses-${org.id}`} name="meses" className={SELECT} defaultValue="1">
                        <option value="1">1</option>
                        <option value="3">3</option>
                        <option value="6">6</option>
                        <option value="12">12</option>
                      </select>
                    </div>
                    <div className="grid gap-1">
                      <label className="text-xs text-muted-foreground" htmlFor={`pago-medio-${org.id}`}>Medio</label>
                      <select id={`pago-medio-${org.id}`} name="medio" className={SELECT} defaultValue="transferencia">
                        <option value="transferencia">Transferencia</option>
                        <option value="nequi">Nequi</option>
                        <option value="daviplata">Daviplata</option>
                        <option value="wompi">Wompi</option>
                        <option value="pse">PSE</option>
                        <option value="efectivo">Efectivo</option>
                        <option value="otro">Otro</option>
                      </select>
                    </div>
                    <div className="grid gap-1">
                      <label className="text-xs text-muted-foreground" htmlFor={`pago-ref-${org.id}`}>Referencia</label>
                      <input id={`pago-ref-${org.id}`} name="referencia" maxLength={120} className={cn(SELECT, "w-40")} placeholder="Comprobante" />
                    </div>
                    <Button size="sm">Registrar y renovar</Button>
                  </form>
                  <p className="mt-1 text-xs text-muted-foreground">El pago extiende la vigencia por los meses indicados (suma desde el vencimiento si aún está vigente).</p>
                </details>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">
          Pagos{" "}
          <span className="text-sm font-normal text-muted-foreground">({pagosData.length})</span>
        </h2>
        <div className="flex gap-2">
          <a href="/app/dueno/respaldo?tabla=bufetes" download className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium hover:bg-accent">
            Respaldo de bufetes (CSV)
          </a>
          <a href="/app/dueno/respaldo?tabla=pagos" download className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium hover:bg-accent">
            Respaldo de pagos (CSV)
          </a>
        </div>
      </div>
      {pagosData.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aún no has registrado pagos. Regístralos en cada bufete, en “Registrar pago”.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-2 font-medium">Fecha</th>
                <th className="p-2 font-medium">Bufete</th>
                <th className="p-2 font-medium">Monto</th>
                <th className="p-2 font-medium">Meses</th>
                <th className="p-2 font-medium">Medio</th>
                <th className="p-2 font-medium">Vigente hasta</th>
                <th className="p-2 font-medium">Referencia</th>
              </tr>
            </thead>
            <tbody>
              {pagosData.slice(0, 100).map((p) => (
                <tr key={p.id} className="border-t">
                  <td className="p-2 whitespace-nowrap tabular-nums">{fechaCorta(p.creado_en)}</td>
                  <td className="p-2">{nombrePor.get(p.organizacion_id) ?? "—"}</td>
                  <td className="p-2 whitespace-nowrap tabular-nums">{pesos(Number(p.monto))}</td>
                  <td className="p-2 tabular-nums">{p.meses}</td>
                  <td className="p-2">{MEDIO_NOMBRE[p.medio] ?? p.medio}</td>
                  <td className="p-2 whitespace-nowrap tabular-nums">{p.vence_hasta ? fechaCorta(p.vence_hasta) : "—"}</td>
                  <td className="p-2 text-muted-foreground">{p.referencia ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="mt-10 mb-3 text-lg font-semibold tracking-tight">
        ¿Te llamamos?{" "}
        <span className="text-sm font-normal text-muted-foreground">
          ({llamadasPendientes} {llamadasPendientes === 1 ? "pendiente" : "pendientes"})
        </span>
      </h2>
      {llamadas.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nadie ha pedido una llamada todavía.</p>
      ) : (
        <ul className="grid gap-2">
          {[...llamadas]
            .sort((a, b) => Number(Boolean(a.atendida_en)) - Number(Boolean(b.atendida_en)))
            .map((l) => (
              <li key={l.id} className={cn("rounded-lg border p-3 text-sm", l.atendida_en && "opacity-60")}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {l.nombre}
                      {l.organizacion ? ` · ${l.organizacion.nombre}` : ""}
                    </p>
                    <p className="text-muted-foreground">
                      <a href={`tel:${l.telefono.replace(/[^0-9+]/g, "")}`} className="text-primary underline-offset-4 hover:underline">
                        {l.telefono}
                      </a>{" "}
                      · {HORARIOS_LLAMADA[l.horario]} ·{" "}
                      <a href={`mailto:${l.email}`} className="text-primary underline-offset-4 hover:underline">
                        {l.email}
                      </a>{" "}
                      · {fechaHora(l.creada_en)}
                    </p>
                    {l.motivo && <p className="mt-1 whitespace-pre-line break-words">{l.motivo}</p>}
                  </div>
                  <form action={marcarLlamada}>
                    <input type="hidden" name="id" value={l.id} />
                    <input type="hidden" name="atendida" value={l.atendida_en ? "0" : "1"} />
                    <Button size="sm" variant={l.atendida_en ? "ghost" : "outline"}>
                      {l.atendida_en ? "Volver a pendiente" : "Marcar atendida"}
                    </Button>
                  </form>
                </div>
              </li>
            ))}
        </ul>
      )}

      <h2 className="mt-10 mb-3 text-lg font-semibold tracking-tight">Solicitudes de demo</h2>
      {(demos ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no hay solicitudes.</p>
      ) : (
        <ul className="grid gap-2">
          {(demos ?? []).map((d) => (
            <li key={d.id} className="rounded-lg border p-3 text-sm">
              <p className="font-medium">
                {d.nombre}
                {d.bufete ? ` · ${d.bufete}` : ""}
              </p>
              <p className="text-muted-foreground">
                <a href={`mailto:${d.email}`} className="text-primary underline-offset-4 hover:underline">
                  {d.email}
                </a>
                {d.telefono ? ` · ${d.telefono}` : ""}
                {d.procesos_aprox ? ` · ~${d.procesos_aprox} procesos` : ""} · {fechaHora(d.creada_en)}
              </p>
              {d.mensaje && <p className="mt-1 whitespace-pre-line">{d.mensaje}</p>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
