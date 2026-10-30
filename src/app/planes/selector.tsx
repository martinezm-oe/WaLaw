"use client";

import { Calculator, Check } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MESES_PAGADOS_EN_ANUAL, PLANES, pesos, precioAnual, simularPlan } from "@/lib/planes";
import { cn } from "@/lib/utils";

const ATAJOS = [50, 150, 400, 1000];

/** Lee un número escrito por la persona ("1.200" o "1200"); vacío o inválido → 0. */
const numero = (texto: string) => Number(texto.replace(/\D/g, "").slice(0, 6)) || 0;

export function SelectorPlanes() {
  const [anual, setAnual] = useState(false);
  const [procesosTxt, setProcesosTxt] = useState("150");
  const [personasTxt, setPersonasTxt] = useState("3");
  const ahorro = Math.round((1 - MESES_PAGADOS_EN_ANUAL / 12) * 100);
  const procesos = numero(procesosTxt);
  const personas = numero(personasTxt);
  const sim = procesos > 0 ? simularPlan(procesos, personas || 1) : null;
  const elegido = sim?.plan.id ?? null;

  return (
    <div>
      <section aria-labelledby="simulador-titulo" className="mx-auto mb-10 max-w-3xl rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
        <h2 id="simulador-titulo" className="flex items-center gap-2 text-lg font-semibold">
          <Calculator className="size-5 text-primary" aria-hidden /> Calcula cuánto pagarías
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="sim-procesos">¿Cuántos procesos vigila tu bufete?</Label>
            <Input
              id="sim-procesos"
              inputMode="numeric"
              value={procesosTxt}
              onChange={(e) => setProcesosTxt(e.target.value)}
              aria-describedby="sim-atajos"
            />
            <div id="sim-atajos" className="flex flex-wrap gap-1.5" role="group" aria-label="Cantidades frecuentes">
              {ATAJOS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setProcesosTxt(String(n))}
                  aria-pressed={procesos === n}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums transition-colors",
                    procesos === n ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent"
                  )}
                >
                  {n.toLocaleString("es-CO")}
                </button>
              ))}
            </div>
          </div>
          <div className="grid content-start gap-2">
            <Label htmlFor="sim-personas">¿Cuántas personas lo usarán?</Label>
            <Input id="sim-personas" inputMode="numeric" value={personasTxt} onChange={(e) => setPersonasTxt(e.target.value)} />
          </div>
        </div>
        <div className="mt-5 rounded-xl bg-muted/50 p-4" aria-live="polite">
          {procesos === 0 ? (
            <p className="text-sm text-muted-foreground">Escribe cuántos procesos vigilan para ver el plan y el valor.</p>
          ) : !sim ? (
            <p className="text-sm">
              Para <strong>{procesos.toLocaleString("es-CO")} procesos</strong> armamos un plan a la medida.{" "}
              <Link href="/#demo" className="font-medium text-primary underline-offset-4 hover:underline">
                Hablemos
              </Link>
              .
            </p>
          ) : (
            <div className="grid gap-1">
              <p className="text-sm text-muted-foreground">
                Para {procesos.toLocaleString("es-CO")} {procesos === 1 ? "proceso" : "procesos"} y {personas || 1}{" "}
                {(personas || 1) === 1 ? "persona" : "personas"}, te sirve el plan
              </p>
              <p className="text-2xl font-semibold" data-simulacion>
                {sim.plan.nombre}:{" "}
                <span className="tabular-nums">{pesos(anual ? sim.anual : sim.mensual)}</span>
                <span className="text-base font-normal text-muted-foreground">{anual ? " /año" : " /mes"}</span>
              </p>
              <p className="text-sm text-muted-foreground">
                {anual
                  ? `Pagando el año ahorras ${pesos(sim.ahorroAnual)}.`
                  : `Unos ${pesos(sim.porProceso)} por proceso al mes. Pagando el año ahorras ${pesos(sim.ahorroAnual)}.`}{" "}
                Revisarlos a mano cada día hábil tomaría unas <strong>{sim.horasManuales.toLocaleString("es-CO")} horas al mes</strong>.
              </p>
            </div>
          )}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Valores más IVA. El tiempo es un estimado de 3 minutos por proceso consultado a mano en la página de la Rama Judicial.
        </p>
      </section>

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
            data-plan={p.id}
            className={cn(
              "relative flex flex-col rounded-2xl border bg-card p-6 shadow-sm",
              (elegido ? elegido === p.id : p.destacado) && "border-primary ring-1 ring-primary"
            )}
          >
            {(elegido ? elegido === p.id : p.destacado) && (
              <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-0.5 text-xs font-semibold text-primary-foreground">
                {elegido ? "Recomendado para tu bufete" : "Recomendado"}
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
                <span>
                  Hasta <strong>{p.procesos.toLocaleString("es-CO")}</strong> procesos
                </span>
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
