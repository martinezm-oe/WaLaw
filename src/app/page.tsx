import { BellRing, Clock, FileSpreadsheet, ShieldCheck, Smartphone, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Cabecera } from "@/components/publico/cabecera";
import { Pie } from "@/components/publico/pie";
import { Button } from "@/components/ui/button";

import { FormularioDemo } from "./demo/formulario";

export const metadata: Metadata = {
  title: { absolute: "Walaw — Vigilancia de procesos judiciales para bufetes en Colombia" },
  description:
    "Walaw revisa cada madrugada tus procesos en la Rama Judicial y te avisa antes de las 8:00 a. m. solo lo que cambió. Prueba 15 días gratis.",
  openGraph: {
    title: "Walaw — Tus procesos al día antes de las 8:00 a. m.",
    description: "Vigilancia diaria de procesos judiciales para bufetes en Colombia.",
    locale: "es_CO",
    type: "website",
  },
};

const PASOS = [
  { n: "1", titulo: "Registra tus radicados", texto: "Uno por uno o todos de una vez con un Excel. Walaw trae de inmediato el historial del proceso." },
  { n: "2", titulo: "Walaw revisa dos veces al día", texto: "Desde las 4:00 a. m. consulta la Rama Judicial proceso por proceso y detecta las actuaciones nuevas. A las 3:00 p. m. vuelve a revisar." },
  { n: "3", titulo: "Recibe solo lo nuevo", texto: "Antes de las 8:00 a. m. cada abogado recibe un correo con lo que cambió en sus procesos. Si no hubo cambios, no te molestamos." },
];

const BENEFICIOS = [
  { icono: Clock, titulo: "Recupera horas cada semana", texto: "Nadie del bufete tiene que entrar a revisar radicado por radicado." },
  { icono: BellRing, titulo: "Que no se pase un término", texto: "Las actuaciones nuevas se resaltan, con las fechas de término cuando el juzgado las publica." },
  { icono: Users, titulo: "Todo el equipo, cada uno lo suyo", texto: "Asigna responsables: cada abogado recibe los avisos de sus procesos y el administrador ve el panorama." },
  { icono: FileSpreadsheet, titulo: "Reportes en Excel", texto: "Procesos, actuaciones por fechas e informe de qué tiene cada abogado, listos para el cliente o la junta." },
  { icono: Smartphone, titulo: "En el celular", texto: "Instala Walaw como app en tu celular y revisa tus procesos desde el juzgado o la oficina." },
  { icono: ShieldCheck, titulo: "Tus datos, solo tuyos", texto: "Cada bufete ve únicamente su información. La separación está garantizada por la base de datos." },
];

const PREGUNTAS = [
  {
    p: "¿De dónde saca Walaw la información?",
    r: "De la Consulta de Procesos Nacional Unificada de la Rama Judicial, la misma fuente pública que consultarías a mano. Walaw no inventa ni interpreta: muestra lo que el juzgado registró.",
  },
  {
    p: "¿Qué pasa si la página de la Rama Judicial está caída?",
    r: "Pasa con frecuencia. Walaw reintenta varias veces durante la madrugada. Si aun así no logra consultar un proceso, te lo dice claramente (“no consultado”) en lugar de mostrarte información vieja como si fuera de hoy.",
  },
  {
    p: "¿Funciona con procesos del Consejo de Estado (SAMAI)?",
    r: "Puedes registrarlos y llevar su control en Walaw. La consulta automática en SAMAI está en preparación; mientras tanto te indicamos cuáles revisar allá.",
  },
  {
    p: "¿Walaw reemplaza la revisión del expediente?",
    r: "No. Walaw te avisa qué cambió para que sepas dónde mirar. Las decisiones y los términos siempre deben verificarse en el expediente y en los estados del despacho.",
  },
  {
    p: "¿Cómo es la prueba gratis?",
    r: "15 días con todas las funciones, sin tarjeta de crédito. Al terminar eliges un plan; si no, tus procesos dejan de consultarse pero no se borran.",
  },
  {
    p: "¿Puedo subir todos mis procesos de una vez?",
    r: "Sí. Descarga la plantilla de Excel, pega tus radicados y súbela. Walaw te avisa cuáles tenían errores (por ejemplo, radicados incompletos).",
  },
];

/** Vista previa ilustrativa del correo (datos de ejemplo, no reales). */
function VistaPrevia() {
  return (
    <div className="relative mx-auto w-full max-w-sm" aria-hidden>
      <div className="rounded-2xl border bg-card p-4 shadow-xl">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Walaw</span>
          <span>7:42 a. m.</span>
        </div>
        <p className="mt-3 text-sm font-semibold">Buenos días, Laura</p>
        <p className="text-xs text-muted-foreground">Hubo movimiento en 2 de tus procesos:</p>
        {[
          { a: "Ejecutivo — Cliente A", t: "Auto libra mandamiento de pago" },
          { a: "Verbal — Cliente B", t: "Fijación en estado" },
        ].map((x) => (
          <div key={x.a} className="mt-3 rounded-lg border p-3">
            <p className="text-xs font-medium">{x.a}</p>
            <p className="mt-1 flex items-center gap-2 text-sm">
              <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground uppercase">Nueva</span>
              {x.t}
            </p>
          </div>
        ))}
        <p className="mt-3 text-center text-[11px] text-muted-foreground">Ejemplo ilustrativo</p>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <>
      <Cabecera />
      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:py-20 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="text-sm font-medium text-primary">Vigilancia judicial para bufetes en Colombia</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              Entérate de lo que pasó en tus procesos antes de las 8:00 a. m.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">
              Walaw revisa tus procesos en la Rama Judicial cada madrugada y otra vez en la tarde, y te avisa solo lo que cambió.
              Sin entrar radicado por radicado.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button size="lg" asChild>
                <Link href="/registro">Probar 15 días gratis</Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="#demo">Solicitar una demo</Link>
              </Button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">Sin tarjeta de crédito · Listo en 5 minutos</p>
          </div>
          <VistaPrevia />
        </section>

        <section className="border-y bg-muted/30">
          <div className="mx-auto max-w-6xl px-4 py-14">
            <h2 className="text-2xl font-semibold tracking-tight">Cómo funciona</h2>
            <ol className="mt-8 grid gap-6 md:grid-cols-3">
              {PASOS.map((s) => (
                <li key={s.n} className="rounded-xl border bg-card p-5">
                  <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                    {s.n}
                  </span>
                  <h3 className="mt-4 font-semibold">{s.titulo}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{s.texto}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-2xl font-semibold tracking-tight">Pensado para el día a día del bufete</h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {BENEFICIOS.map(({ icono: Icono, titulo, texto }) => (
              <div key={titulo}>
                <Icono className="size-5 text-primary" aria-hidden />
                <h3 className="mt-3 font-semibold">{titulo}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{texto}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-primary text-primary-foreground">
          <div className="mx-auto max-w-6xl px-4 py-12">
            <h2 className="text-2xl font-semibold tracking-tight">Honestos con la fuente</h2>
            <p className="mt-3 max-w-3xl opacity-90">
              La página de la Rama Judicial se cae seguido. Cuando eso pasa, Walaw reintenta y, si no lo logra, te dice claramente qué
              procesos no pudo consultar. Nunca te mostrará información vieja como si fuera de hoy.
            </p>
          </div>
        </section>

        <section id="preguntas" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-14">
          <h2 className="text-2xl font-semibold tracking-tight">Preguntas frecuentes</h2>
          <div className="mt-6 divide-y rounded-xl border">
            {PREGUNTAS.map((q) => (
              <details key={q.p} className="group p-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {q.p}
                  <span className="text-muted-foreground transition-transform group-open:rotate-45" aria-hidden>
                    +
                  </span>
                </summary>
                <p className="mt-2 text-sm text-muted-foreground">{q.r}</p>
              </details>
            ))}
          </div>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            ¿Quieres ver los precios?{" "}
            <Link href="/planes" className="font-medium text-primary underline-offset-4 hover:underline">
              Mira los planes
            </Link>
          </p>
        </section>

        <section id="demo" className="scroll-mt-20 border-t bg-muted/30">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 lg:grid-cols-[1fr_1.4fr]">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Solicita una demo</h2>
              <p className="mt-3 text-muted-foreground">
                Te mostramos Walaw con procesos reales de tu bufete en 15 minutos y te ayudamos con la carga inicial.
              </p>
            </div>
            <FormularioDemo />
          </div>
        </section>
      </main>
      <Pie />
    </>
  );
}
