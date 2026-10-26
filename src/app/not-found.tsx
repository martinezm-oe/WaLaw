import Link from "next/link";

import { Logo } from "@/components/marca/logo";
import { Button } from "@/components/ui/button";

export default function NoEncontrada() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <Logo />
      <p className="text-sm font-medium text-primary">Error 404</p>
      <h1 className="text-2xl font-semibold tracking-tight">Esta página no existe</h1>
      <p className="max-w-sm text-muted-foreground">Puede que el enlace esté mal escrito o que el proceso haya sido eliminado.</p>
      <div className="flex gap-2">
        <Button asChild>
          <Link href="/app">Ir a mis procesos</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/">Página de inicio</Link>
        </Button>
      </div>
    </main>
  );
}
