import { Bell, CalendarClock, Scale } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const pasos = [
  {
    icon: Scale,
    titulo: "Registra tus radicados",
    texto: "Agrega tus procesos con el número de radicación de 23 dígitos.",
  },
  {
    icon: CalendarClock,
    titulo: "Consulta diaria automática",
    texto: "Cada madrugada revisamos las fuentes oficiales de la Rama Judicial.",
  },
  {
    icon: Bell,
    titulo: "Aviso antes de las 8:00 a. m.",
    texto: "Recibe solo las actuaciones nuevas de tus procesos, sin revisar uno por uno.",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col px-4 py-10 sm:py-16">
      <header className="flex items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon.svg" alt="" width={32} height={32} className="rounded-md" />
        <span className="text-xl font-semibold tracking-tight">Walaw</span>
      </header>

      <section className="mt-12 sm:mt-20">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Vigilancia de procesos judiciales para tu bufete
        </h1>
        <p className="mt-4 max-w-xl text-base text-muted-foreground sm:text-lg">
          Walaw consulta a diario tus procesos y te avisa cuando hay actuaciones nuevas.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button size="lg" asChild>
            <Link href="/registro">Prueba 15 días gratis</Link>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <Link href="/ingresar">Ingresar</Link>
          </Button>
        </div>
      </section>

      <section className="mt-12 grid gap-4 sm:grid-cols-3">
        {pasos.map(({ icon: Icon, titulo, texto }) => (
          <Card key={titulo} className="gap-3">
            <CardHeader>
              <Icon className="size-5 text-primary" aria-hidden />
              <CardTitle className="mt-2 text-base">{titulo}</CardTitle>
            </CardHeader>
            <CardContent>
              <CardDescription>{texto}</CardDescription>
            </CardContent>
          </Card>
        ))}
      </section>

      <footer className="mt-auto pt-16 text-xs text-muted-foreground">
        © {new Date().getFullYear()} Walaw · Colombia
      </footer>
    </main>
  );
}
