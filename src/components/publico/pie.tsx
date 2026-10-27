import Link from "next/link";

import { Logo } from "@/components/marca/logo";

export function Pie() {
  return (
    <footer className="border-t bg-muted/30">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm sm:grid-cols-[1fr_auto]">
        <div>
          <Logo />
          <p className="mt-2 max-w-sm text-muted-foreground">Vigilancia diaria de procesos judiciales para bufetes en Colombia.</p>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-muted-foreground" aria-label="Pie de página">
          <Link href="/planes" className="hover:text-foreground">Planes</Link>
          <Link href="/#demo" className="hover:text-foreground">Solicitar demo</Link>
          <Link href="/ingresar" className="hover:text-foreground">Ingresar</Link>
          <Link href="/registro" className="hover:text-foreground">Crear cuenta</Link>
          <Link href="/terminos" className="hover:text-foreground">Términos de uso</Link>
          <Link href="/privacidad" className="hover:text-foreground">Tratamiento de datos</Link>
        </nav>
        <p className="text-xs text-muted-foreground sm:col-span-2">
          © {new Date().getFullYear()} Walaw · Colombia. Walaw consulta fuentes públicas de la Rama Judicial; no reemplaza la revisión
          del expediente.
        </p>
      </div>
    </footer>
  );
}
