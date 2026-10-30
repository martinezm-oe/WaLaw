import type { Metadata } from "next";
import Link from "next/link";

import { Cabecera } from "@/components/publico/cabecera";
import { Pie } from "@/components/publico/pie";

import { SelectorPlanes } from "./selector";

export const metadata: Metadata = {
  title: "Planes",
  description: "Planes de Walaw según el número de procesos que vigila tu bufete. Prueba 15 días gratis, sin tarjeta.",
};

export default function PlanesPage() {
  return (
    <>
      <Cabecera />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Un plan según los procesos de tu bufete</h1>
          <p className="mt-3 text-muted-foreground">
            Todos los planes incluyen la revisión de cada madrugada y cada tarde, el correo antes de las 8:00 a. m. y la app en el celular. Empieza con 15 días
            gratis, sin tarjeta de crédito.
          </p>
        </div>
        <SelectorPlanes />
        <p className="mt-8 text-center text-sm text-muted-foreground">
          ¿Más de 2.000 procesos o necesitas algo especial?{" "}
          <Link href="/#demo" className="font-medium text-primary underline-offset-4 hover:underline">
            Hablemos
          </Link>
          .
        </p>
      </main>
      <Pie />
    </>
  );
}
