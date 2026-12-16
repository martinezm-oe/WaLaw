"use client";

import { Activity, Bell, CalendarDays, CircleHelp, Contact, FileSpreadsheet, FolderOpen, Home, Settings, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { IconoEnlace } from "@/components/app/cargando-enlace";
import { cn } from "@/lib/utils";

export const SECCIONES = [
  { href: "/app", etiqueta: "Inicio", icono: Home },
  { href: "/app/procesos", etiqueta: "Procesos", icono: FolderOpen },
  { href: "/app/agenda", etiqueta: "Agenda", icono: CalendarDays, soloEscritorio: true },
  { href: "/app/clientes", etiqueta: "Clientes", icono: Contact, soloEscritorio: true },
  { href: "/app/notificaciones", etiqueta: "Avisos", icono: Bell },
  { href: "/app/equipo", etiqueta: "Equipo", icono: Users },
  { href: "/app/reportes", etiqueta: "Reportes", icono: FileSpreadsheet, soloEscritorio: true },
  { href: "/app/ajustes", etiqueta: "Ajustes", icono: Settings },
  { href: "/app/ayuda", etiqueta: "Ayuda", icono: CircleHelp, soloEscritorio: true },
] as const;

function activa(ruta: string, href: string) {
  return href === "/app" ? ruta === "/app" : ruta === href || ruta.startsWith(href + "/");
}

function Contador({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="ml-auto min-w-5 rounded-full bg-primary px-1.5 text-center text-[11px] leading-5 font-semibold text-primary-foreground">
      {n > 99 ? "99+" : n}
    </span>
  );
}

/** Menú lateral (computador). */
export function MenuLateral({ noLeidas, dueno = false, admin = false }: { noLeidas: number; dueno?: boolean; admin?: boolean }) {
  const ruta = usePathname();
  const secciones: { href: string; etiqueta: string; icono: typeof Home }[] = [...SECCIONES];
  // El monitor de consultas es solo para el administrador del bufete (va después de Reportes)
  if (admin) secciones.splice(secciones.findIndex((s) => s.href === "/app/reportes") + 1, 0, { href: "/app/consultas", etiqueta: "Consultas", icono: Activity });
  if (dueno) secciones.push({ href: "/app/dueno", etiqueta: "Panel del dueño", icono: ShieldCheck });
  return (
    <nav className="grid gap-1">
      {secciones.map(({ href, etiqueta, icono: Icono }) => (
        <Link
          key={href}
          href={href}
          data-recorrido={href}
          className={cn(
            "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
            activa(ruta, href)
              ? "bg-primary/10 text-primary"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          )}
        >
          <IconoEnlace icono={Icono} className="size-4" />
          {etiqueta}
          {href === "/app/notificaciones" && <Contador n={noLeidas} />}
        </Link>
      ))}
    </nav>
  );
}

/** Menú inferior (celular). */
export function MenuInferior({ noLeidas }: { noLeidas: number }) {
  const ruta = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden">
      <ul className="grid grid-cols-5">
        {SECCIONES.filter((s) => !("soloEscritorio" in s)).map(({ href, etiqueta, icono: Icono }) => (
          <li key={href}>
            <Link
              href={href}
              data-recorrido={href}
              className={cn(
                "relative flex flex-col items-center gap-1 py-2 text-[11px] font-medium",
                activa(ruta, href) ? "text-primary" : "text-muted-foreground"
              )}
            >
              <IconoEnlace icono={Icono} className="size-5" />
              {etiqueta}
              {href === "/app/notificaciones" && noLeidas > 0 && (
                <span className="absolute top-1 left-1/2 ml-2 size-2 rounded-full bg-destructive" aria-label={`${noLeidas} sin leer`} />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
