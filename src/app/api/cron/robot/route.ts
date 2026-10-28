import { crearRutaRobot } from "@/lib/robot-ruta";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Revisión de la madrugada (Vercel Cron, 4:00 a. m. hora Colombia). Al cerrar envía los correos diarios. */
export const GET = crearRutaRobot("manana");
