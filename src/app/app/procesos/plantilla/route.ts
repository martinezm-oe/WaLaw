import { crearPlantillaProcesos } from "@/lib/excel";
import { obtenerSesion } from "@/lib/sesion";

export async function GET() {
  await obtenerSesion();
  const archivo = await crearPlantillaProcesos();
  return new Response(new Uint8Array(archivo), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="plantilla-procesos-walaw.xlsx"',
    },
  });
}
