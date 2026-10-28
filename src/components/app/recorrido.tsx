"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { marcarBienvenidaVista } from "@/app/app/bienvenida/acciones";
import { Button } from "@/components/ui/button";

type Paso = { objetivo?: string; titulo: string; texto: string };

const PASOS: Paso[] = [
  {
    titulo: "Bienvenido a Walaw",
    texto: "En un minuto te mostramos dónde está todo. Walaw revisa tus procesos en la Rama Judicial y te avisa solo de lo nuevo.",
  },
  {
    objetivo: "/app/procesos",
    titulo: "1. Registra tus procesos",
    texto: "Agrégalos uno por uno, pega una lista de radicados o sube un Excel. Desde ese momento Walaw los revisa cada madrugada y cada tarde.",
  },
  {
    objetivo: "/app/notificaciones",
    titulo: "2. Revisa tus avisos",
    texto: "Aquí aparece cada actuación nueva. Antes de las 8:00 a. m. también te llega un correo con lo que cambió.",
  },
  {
    objetivo: "/app/reportes",
    titulo: "3. Descarga reportes",
    texto: "Exporta a Excel tus procesos y sus actuaciones para tu equipo o tus clientes (desde el computador).",
  },
  {
    objetivo: "/app/ayuda",
    titulo: "¿Te ayudamos a empezar?",
    texto: "En Ayuda están las respuestas a las dudas más comunes. Si prefieres, te llamamos y te ayudamos a cargar tus procesos.",
  },
];

const ANCHO = 320;
const MARGEN = 16;

type Caja = { top: number; left: number; width: number; height: number };

/** Busca el elemento visible del menú que corresponde al paso (menú lateral en computador, inferior en celular). */
function buscarObjetivo(objetivo?: string): Caja | null {
  if (!objetivo) return null;
  for (const el of document.querySelectorAll<HTMLElement>(`[data-recorrido="${objetivo}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return { top: r.top, left: r.left, width: r.width, height: r.height };
  }
  return null;
}

/** Dónde poner la burbuja: a la derecha del menú lateral, encima del menú inferior o centrada. */
function posicionar(caja: Caja | null, alto: number) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const ancho = Math.min(ANCHO, vw - 2 * MARGEN);
  if (!caja) return { top: Math.max(MARGEN, (vh - alto) / 2), left: (vw - ancho) / 2, ancho };
  const limitarTop = (t: number) => Math.min(Math.max(MARGEN, t), vh - alto - MARGEN);
  const limitarLeft = (l: number) => Math.min(Math.max(MARGEN, l), vw - ancho - MARGEN);
  if (caja.left + caja.width + 12 + ancho + MARGEN <= vw) {
    return { top: limitarTop(caja.top + caja.height / 2 - 40), left: caja.left + caja.width + 12, ancho };
  }
  if (caja.top - 12 - alto >= MARGEN) {
    return { top: caja.top - 12 - alto, left: limitarLeft(caja.left + caja.width / 2 - ancho / 2), ancho };
  }
  return { top: limitarTop(caja.top + caja.height + 12), left: limitarLeft(caja.left + caja.width / 2 - ancho / 2), ancho };
}

/**
 * Recorrido corto de bienvenida (la primera vez que alguien entra, o desde Ayuda → "Ver el recorrido").
 * Resalta cada sección del menú con una burbuja; se puede saltar en cualquier momento (Esc).
 */
export function Recorrido({ primeraVez }: { primeraVez: boolean }) {
  const ruta = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const pedido = params.get("recorrido") === "1";
  const [abierto, setAbierto] = useState(false);
  const [paso, setPaso] = useState(0);
  const [caja, setCaja] = useState<Caja | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; ancho: number } | null>(null);
  const burbuja = useRef<HTMLDivElement>(null);
  const guardado = useRef(false);

  useEffect(() => {
    // Ya lo vio en esta visita: no se repite al volver a Inicio (salvo que lo pida desde Ayuda)
    if (ruta === "/app" && (pedido || (primeraVez && !guardado.current))) {
      setPaso(0);
      setAbierto(true);
      // Se guarda como visto al mostrarlo: así sale una sola vez aunque recargue la página
      if (!guardado.current) {
        guardado.current = true;
        void marcarBienvenidaVista();
      }
    }
  }, [ruta, primeraVez, pedido]);

  const actual = PASOS[paso];

  const medir = useCallback(() => {
    const c = buscarObjetivo(actual?.objetivo);
    setCaja(c);
    setPos(posicionar(c, burbuja.current?.offsetHeight ?? 200));
  }, [actual]);

  useLayoutEffect(() => {
    if (!abierto) return;
    medir();
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => {
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [abierto, medir]);

  // Foco en la burbuja en cada paso (lectores de pantalla y teclado)
  useEffect(() => {
    if (abierto) burbuja.current?.focus();
  }, [abierto, paso]);

  const cerrar = useCallback(() => {
    setAbierto(false);
    if (pedido) router.replace("/app", { scroll: false });
  }, [pedido, router]);

  useEffect(() => {
    if (!abierto) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") cerrar();
      if (e.key === "ArrowRight" && paso < PASOS.length - 1) setPaso((p) => p + 1);
      if (e.key === "ArrowLeft" && paso > 0) setPaso((p) => p - 1);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [abierto, paso, cerrar]);

  if (!abierto || !actual) return null;
  const ultimo = paso === PASOS.length - 1;

  return (
    <div className="fixed inset-0 z-50" data-recorrido-abierto>
      {/* Fondo oscuro con un "hueco" sobre la sección del menú que se explica */}
      {caja ? (
        <div
          aria-hidden
          className="pointer-events-none fixed rounded-lg ring-2 ring-primary transition-all duration-200"
          style={{
            top: caja.top - 4,
            left: caja.left - 4,
            width: caja.width + 8,
            height: caja.height + 8,
            boxShadow: "0 0 0 9999px rgb(15 23 42 / 0.55)",
          }}
        />
      ) : (
        <div aria-hidden className="fixed inset-0 bg-slate-900/55" />
      )}
      <div
        ref={burbuja}
        role="dialog"
        aria-modal="true"
        aria-labelledby="recorrido-titulo"
        aria-describedby="recorrido-texto"
        tabIndex={-1}
        className="fixed rounded-xl border bg-card p-4 text-card-foreground shadow-lg outline-none"
        style={{ top: pos?.top ?? -9999, left: pos?.left ?? 0, width: pos?.ancho ?? ANCHO }}
      >
        <div className="flex items-start justify-between gap-2">
          <h2 id="recorrido-titulo" className="font-semibold">
            {actual.titulo}
          </h2>
          <button
            type="button"
            onClick={cerrar}
            className="-m-1 rounded p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <X className="size-4" aria-hidden />
            <span className="sr-only">Saltar el recorrido</span>
          </button>
        </div>
        <p id="recorrido-texto" className="mt-1 text-sm text-muted-foreground">
          {actual.texto}
        </p>
        {ultimo && (
          <Link
            href="/app/ayuda#llamada"
            onClick={cerrar}
            className="mt-3 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Quiero que me llamen
          </Link>
        )}
        <div className="mt-4 flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground" aria-live="polite">
            Paso {paso + 1} de {PASOS.length}
          </span>
          <div className="flex gap-2">
            {paso === 0 ? (
              <Button variant="ghost" size="sm" onClick={cerrar}>
                Saltar
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setPaso(paso - 1)}>
                Anterior
              </Button>
            )}
            <Button size="sm" onClick={() => (ultimo ? cerrar() : setPaso(paso + 1))}>
              {ultimo ? "Empezar" : "Siguiente"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
