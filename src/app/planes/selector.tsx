"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { MESES_PAGADOS_EN_ANUAL, PLANES, pesos, precioAnual } from "@/lib/planes";
import { cn } from "@/lib/utils";

export function SelectorPlanes() {
  const [anual, setAnual] = useState(false);
  const ahorro = Math.round((1 - MESES_PAGADOS_EN_ANUAL / 12) * 100);

  return (
    <div>
      <div className="mb-8 flex justify-center">
        <div className="inline-flex rounded-full border bg-muted/50 p-1 text-sm" role="radiogroup" aria-label="Forma de pago">
          {[
            { v: false, t: "Mensual" },
            { v: true, t: `Anual · ahorra ${ahorro} %` },
          ].map((o) => (
            <button
              key={String(o.v)}
              type="button"
              role="radio"
              aria-checked={anual === o.v}
              onClick={() => setAnual(o.v)}
              className={cn("rounded-full px-4 py-1.5 font-medium transition-colors", anual === o.v ? "bg-background shadow-sm" : "text-muted-foreground")}
            >
              {o.t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {PLANES.map((p) => (
          <div
            key={p.id}
            className={cn("relative flex flex-col rounded-2xl border bg-card p-6 shadow-sm", p.destacado && "border-primary ring-1 ring-primary")}
          >
            {p.destacado && (
              <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-0.5 text-xs font-semibold text-primary-foreground">
                Recomendado
              </span>
            )}
            <h2 className="text-lg font-semibold">{p.nombre}</h2>
            <p className="text-sm text-muted-foreground">{p.para}</p>
            <p className="mt-4">
              <span className="text-3xl font-semibold tabular-nums">{pesos(anual ? precioAnual(p) : p.mensual)}</span>
              <span className="text-sm text-muted-foreground">{anual ? " /año" : " /mes"}</span>
            </p>
            <p className="h-5 text-xs text-muted-foreground">
              {anual
                ? `Equivale a ${pesos(Math.round(precioAnual(p) / 12 / 1000) * 1000)} al mes · ${12 - MESES_PAGADOS_EN_ANUAL} meses gratis`
                : "Más IVA. Cancela cuando quieras."}
            </p>
            <ul className="mt-5 grid gap-2 text-sm">
              <li className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                Hasta <strong>{p.procesos.toLocaleString("es-CO")}</strong> procesos
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                {p.usuarios === "ilimitados" ? "Usuarios ilimitados" : `Hasta ${p.usuarios} usuarios`}
              </li>
              {p.incluye.map((i) => (
                <li key={i} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  {i}
                </li>
              ))}
            </ul>
            <Button className="mt-6" variant={p.destacado ? "default" : "outline"} asChild>
              <Link href="/registro">Probar 15 días gratis</Link>
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
