import "server-only";

import { after, NextResponse, type NextRequest } from "next/server";

import { cerrarDia, cerrarTarde, corteTarde, correrEslabon, tardeYaCerrada, type Turno, yaEsHoraDeLosCorreos } from "@/lib/robot";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_ESLABONES = 400; // freno de seguridad: ~5 horas de cadena como máximo
const ESPERA_REINTENTO_MS = 40_000;
// Solo pruebas: ROBOT_LIMITE_MS lo acorta para simular una Rama lenta sin esperar un minuto por eslabón
const LIMITE_ESLABON_MS = Number(process.env.ROBOT_LIMITE_MS) || 52_000;

const RUTA: Record<Turno, string> = { manana: "/api/cron/robot", tarde: "/api/cron/robot-tarde" };

/**
 * Crea la ruta del robot para un turno. Vercel Cron llama a la de la mañana a las 4:00 a. m. y a la de
 * la tarde a las 3:00 p. m. (hora Colombia); luego cada una se llama a sí misma hasta terminar.
 * Protegida con CRON_SECRET (Vercel lo envía en el encabezado Authorization).
 *
 * Cada llamada ("eslabón") responde de inmediato y hace su trabajo en segundo plano (after):
 * así quien la llamó no tiene que esperar ni cortar la conexión, y la cadena nunca se rompe.
 *
 * Diferencias de la tarde: consulta lo que no se ha revisado desde el mediodía, reintenta hasta las
 * 5:30 p. m. y al terminar NO envía correos (lo nuevo queda en Avisos y sale en el correo del día siguiente).
 */
export function crearRutaRobot(turno: Turno) {
  return async function GET(request: NextRequest) {
    const secreto = process.env.CRON_SECRET;
    if (!secreto) return NextResponse.json({ error: "Falta CRON_SECRET" }, { status: 500 });
    if (request.headers.get("authorization") !== `Bearer ${secreto}`) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    // Vercel corta la función a los 60 s desde que llega la llamada (contando la espera de reintentos):
    // el trabajo del eslabón termina, a más tardar, a los 52 s, con margen para guardar y llamar al siguiente
    const limite = Date.now() + LIMITE_ESLABON_MS;
    const params = request.nextUrl.searchParams;
    const eslabon = Number(params.get("eslabon") ?? 0) || 0;
    const cerrar = params.get("accion") === "cerrar";
    const esperar = params.get("esperar") === "1";
    // Tarde: el corte se fija en el primer eslabón y viaja por toda la cadena
    const corteRecibido = params.get("corte") ? new Date(params.get("corte") as string) : null;
    const corte = turno === "tarde" ? (corteRecibido && !Number.isNaN(corteRecibido.getTime()) ? corteRecibido : corteTarde()) : undefined;
    const base = process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : request.nextUrl.origin;

    after(async () => {
      const db = createAdminClient();
      // Eslabón final: cierre (mañana: correos, con sus propios 60 s; tarde: solo se anota)
      if (cerrar) {
        if (turno === "tarde") await cerrarTarde(db);
        else await cerrarDia(db);
        return;
      }
      // Si Vercel lanza la revisión de la tarde dos veces, la segunda no repite consultas
      if (turno === "tarde" && eslabon === 0 && (await tardeYaCerrada(db))) return;
      // Este eslabón viene a esperar a que los fallidos cumplan sus 10 minutos antes de reintentar
      if (esperar) await new Promise((r) => setTimeout(r, Number(process.env.ROBOT_ESPERA_MS) || ESPERA_REINTENTO_MS));

      const resultado = await correrEslabon(db, {
        eslabon,
        presupuestoMs: esperar ? 8_000 : undefined,
        turno,
        corte,
        // Este eslabón ya esperó 40 s: no le alcanza para Publicaciones Procesales (va en el siguiente)
        fuentesComplementarias: !esperar,
        limite,
      });

      const siguiente = new URL(RUTA[turno], base);
      siguiente.searchParams.set("eslabon", String(eslabon + 1));
      if (corte) siguiente.searchParams.set("corte", corte.toISOString());
      if (resultado.siguiente === "terminado" || eslabon + 1 >= MAX_ESLABONES) siguiente.searchParams.set("accion", "cerrar");
      else if (resultado.siguiente === "esperar") siguiente.searchParams.set("esperar", "1");
      const llamar = (url: URL) =>
        fetch(url, { headers: { authorization: `Bearer ${secreto}` }, signal: AbortSignal.timeout(15_000) }).catch(() => {});
      // Mañana: si se hizo tarde y aún queda trabajo, los correos salen ya (en su propio eslabón) y la cadena
      // sigue; lo que se encuentre después va en el correo del día siguiente. El cierre es uno solo por día.
      // La tarde nunca envía correos, así que no hay cierre anticipado.
      const cierreAnticipado = turno === "manana" && siguiente.searchParams.get("accion") !== "cerrar" && yaEsHoraDeLosCorreos();
      // El siguiente eslabón responde enseguida (202), así que esta espera es corta
      await Promise.all([
        llamar(siguiente),
        cierreAnticipado ? llamar(new URL(`${RUTA.manana}?eslabon=${eslabon + 1}&accion=cerrar`, base)) : null,
      ]);
    });

    return NextResponse.json({ iniciado: true, eslabon, turno }, { status: 202 });
  };
}
