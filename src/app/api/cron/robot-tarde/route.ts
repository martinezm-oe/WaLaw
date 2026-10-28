import { crearRutaRobot } from "@/lib/robot-ruta";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Segunda revisión del día (Vercel Cron, 3:00 p. m. hora Colombia). Solo avisos en la app, sin correos. */
export const GET = crearRutaRobot("tarde");
