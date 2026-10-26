import type { Metadata } from "next";

import { Encabezado } from "@/components/app/encabezado";

export const metadata: Metadata = { title: "Procesos" };

export default function Pagina() {
  return <Encabezado titulo="Procesos" descripcion="Aquí verás y registrarás los procesos de tu bufete (día 3 del plan)." />;
}
