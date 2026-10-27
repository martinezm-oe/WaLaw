import { Cabecera } from "@/components/publico/cabecera";
import { Pie } from "@/components/publico/pie";
import { VERSION_DOCUMENTOS } from "@/lib/legal";

/** Marco común de las páginas legales: título, fecha de versión y texto con estilos de lectura. */
export function DocumentoLegal({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  const fecha = new Date(`${VERSION_DOCUMENTOS}T12:00:00Z`).toLocaleDateString("es-CO", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Bogota",
  });
  return (
    <>
      <Cabecera />
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">{titulo}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Versión vigente desde el {fecha}.</p>
        <div className="mt-8 grid gap-4 leading-relaxed [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_li]:ml-5 [&_li]:list-disc [&_ol>li]:list-decimal [&_ul]:grid [&_ul]:gap-1 [&_ol]:grid [&_ol]:gap-1 [&_a]:font-medium [&_a]:text-primary [&_a]:underline-offset-4 hover:[&_a]:underline">
          {children}
        </div>
      </main>
      <Pie />
    </>
  );
}

/** Muestra un dato del responsable o, si aún no se ha dado, un aviso visible de que falta. */
export function Dato({ valor }: { valor: string | null }) {
  if (valor) return <>{valor}</>;
  return (
    <span className="rounded bg-amber-100 px-1 text-amber-900 dark:bg-amber-950 dark:text-amber-100">(pendiente de completar)</span>
  );
}
