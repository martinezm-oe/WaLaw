import { Encabezado } from "@/components/app/encabezado";
import { obtenerSesion } from "@/lib/sesion";

export default async function InicioPage() {
  const { perfil } = await obtenerSesion();
  return (
    <>
      <Encabezado titulo={`Hola, ${perfil.nombre.split(" ")[0]}`} descripcion="Resumen de tus procesos." />
      <p className="text-sm text-muted-foreground">El tablero con estadísticas llega en el día 6 del plan.</p>
    </>
  );
}
