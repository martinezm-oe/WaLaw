import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BotonConfirmar } from "@/app/app/procesos/[id]/cliente";
import { Encabezado } from "@/components/app/encabezado";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Organizacion } from "@/lib/db/tipos";
import { esDueno } from "@/lib/dueno";
import { fechaCorta, fechaHora } from "@/lib/formato";
import { diasDePrueba, diasDeSuscripcion, obtenerSesion, organizacionActiva } from "@/lib/sesion";
import { createAdminClient } from "@/lib/supabase/admin";
import { todasLasFilas } from "@/lib/supabase/paginar";

import { activarPlan, activarSinVencimiento, extenderPrueba, suspender } from "./acciones";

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

export default async function PanelDuenoPage() {
  const { email } = await obtenerSesion();
  // Para cualquier otra persona esta página no existe
  if (!esDueno(email)) notFound();

  const db = createAdminClient();
  const [{ data: bufetes }, { data: admins }, { data: procesos }, { data: demos }] = await Promise.all([
    todasLasFilas((desde, hasta) => db.from("organizaciones").select("*").order("creada_en", { ascending: false }).order("id").range(desde, hasta)),
    todasLasFilas((desde, hasta) =>
      db.from("usuarios").select("organizacion_id, nombre, email, rol").order("id").range(desde, hasta)
    ),
    todasLasFilas((desde, hasta) =>
      db.from("procesos").select("organizacion_id").eq("archivado", false).order("id").range(desde, hasta)
    ),
    db.from("solicitudes_demo").select("*").order("creada_en", { ascending: false }).limit(30),
  ]);

  const procesosPor = new Map<string, number>();
  for (const p of procesos) procesosPor.set(p.organizacion_id, (procesosPor.get(p.organizacion_id) ?? 0) + 1);
  const equipoPor = new Map<string, { nombre: string; email: string; rol: string }[]>();
  for (const u of admins) equipoPor.set(u.organizacion_id, [...(equipoPor.get(u.organizacion_id) ?? []), u]);
  const lista = bufetes as Organizacion[];
  const activos = lista.filter((o) => organizacionActiva(o)).length;

  return (
    <>
      <Encabezado
        titulo="Panel del dueño"
        descripcion={`${lista.length} ${lista.length === 1 ? "bufete" : "bufetes"} · ${activos} con vigilancia activa · solo tú ves esta página`}
      />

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
              </CardContent>
            </Card>
          );
        })}
      </div>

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
