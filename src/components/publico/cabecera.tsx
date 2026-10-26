import Link from "next/link";

import { Logo } from "@/components/marca/logo";
import { Button } from "@/components/ui/button";

export function Cabecera() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4">
        <Logo />
        <nav className="flex items-center gap-1 text-sm">
          <Link href="/planes" className="hidden rounded-md px-3 py-2 text-muted-foreground hover:text-foreground sm:block">
            Planes
          </Link>
          <Link href="/#preguntas" className="hidden rounded-md px-3 py-2 text-muted-foreground hover:text-foreground sm:block">
            Preguntas
          </Link>
          <Link href="/ingresar" className="rounded-md px-3 py-2 text-muted-foreground hover:text-foreground">
            Ingresar
          </Link>
          <Button size="sm" asChild>
            <Link href="/registro">Probar gratis</Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}
