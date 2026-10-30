"use client";

import { Loader2, type LucideIcon } from "lucide-react";
import { useLinkStatus } from "next/link";
import { createPortal } from "react-dom";

/**
 * Va DENTRO de un <Link>. Mientras la página que se abrió todavía no llega, muestra una barra
 * delgada arriba de la pantalla. En Vercel el servidor puede tardar 1–2 s y, sin esto, al tocar
 * un enlace la pantalla no cambiaba y parecía que el toque no había funcionado.
 * Solo actúa al navegar dentro de la app: no cambia nada al abrir una página desde cero.
 */
export function CargandoEnlace() {
  const { pending } = useLinkStatus();
  if (!pending || typeof document === "undefined") return null;
  // Se dibuja en <body>: dentro del menú del celular (que tiene desenfoque) "fixed" quedaría pegado al menú
  return createPortal(
    <span
      role="status"
      data-cargando
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] block h-1 overflow-hidden bg-primary/15 print:hidden"
    >
      <span className="barra-cargando block h-full w-1/3 bg-primary" />
      <span className="sr-only">Cargando…</span>
    </span>,
    document.body
  );
}

/** Ícono de un enlace del menú: mientras su página carga, gira (además de la barra de arriba). */
export function IconoEnlace({ icono: Icono, className }: { icono: LucideIcon; className?: string }) {
  const { pending } = useLinkStatus();
  return (
    <>
      {pending ? <Loader2 className={`${className ?? ""} animate-spin`} aria-hidden /> : <Icono className={className} aria-hidden />}
      <CargandoEnlace />
    </>
  );
}
