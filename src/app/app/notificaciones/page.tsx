import type { Metadata } from "next";

import { Encabezado } from "@/components/app/encabezado";

export const metadata: Metadata = { title: "Avisos" };

export default function Pagina() {
  return <Encabezado titulo="Avisos" descripcion="Aquí verás las actuaciones nuevas de tus procesos (día 5 del plan)." />;
}
