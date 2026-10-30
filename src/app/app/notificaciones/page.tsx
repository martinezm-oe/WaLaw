import { BellOff, CheckCheck, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { CargandoEnlace } from "@/components/app/cargando-enlace";
import { Encabezado } from "@/components/app/encabezado";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fechaCorta, radicadoLegible, resumenPartes, titulo } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

import { marcarTodasLeidas } from "./acciones";

export const metadata: Metadata = { title: "Avisos" };

type Aviso = {
  id: string;
  leida: boolean;
  creada_en: string;
  proceso: { id: string; alias: string | null; radicado: string; despacho: string | null; partes: string | null } | null;
  actuacion: { fecha: string | null; actuacion: string; anotacion: string | null } | null;
};

const SELECT_AVISO =
  "id, leida, creada_en, proceso:procesos(id, alias, radicado, despacho, partes), actuacion:actuaciones(fecha, actuacion, anotacion)";
const MAX_AVISOS = 200;

type Reciente = {
  id: string;
  fecha: string;
  actuacion: string;
  anotacion: string | null;
  proceso: { id: string; alias: string | null; radicado: string; despacho: string | null; partes: string | null };
};
const SELECT_RECIENTE = "id, fecha, actuacion, anotacion, proceso:procesos!inner(id, alias, radicado, despacho, partes, responsable_id, archivado)";
const MAX_RECIENTES = 8;

/** Hoy / Ayer / Anteriores, en hora de Bogotá */
function grupoDe(iso: string, ahora = new Date()) {
  const k = (x: Date) => x.toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const d = k(new Date(iso));
  if (d === k(ahora)) return "Hoy";
  if (d === k(new Date(ahora.getTime() - 86_400_000))) return "Ayer";
  return "Anteriores";
}

/** Quita lo que rompería el filtro de la base de datos (comas, paréntesis, comodines). */
function limpiarBusqueda(q: string) {
  return q.replace(/[,()*%\\:"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

export default async function AvisosPage({ searchParams }: { searchParams: Promise<{ ver?: string; q?: string }> }) {
  const { ver, q: qCruda } = await searchParams;
  const soloSinLeer = ver === "sin-leer";
  const q = limpiarBusqueda(qCruda ?? "");
  const { perfil } = await obtenerSesion();
  const supabase = await createClient();

  const base = () => {
    let c = supabase.from("notificaciones").select(SELECT_AVISO).eq("usuario_id", perfil.id);
    if (soloSinLeer) c = c.eq("leida", false);
    return c;
  };

  let filas: unknown[] = [];
  if (!q) {
    const { data } = await base().order("creada_en", { ascending: false }).limit(MAX_AVISOS);
    filas = data ?? [];
  } else {
    // 1) Avisos de procesos que coinciden por radicado, alias, despacho o partes (RLS: solo los del bufete)
    const digitos = q.replace(/[\s.\-]/g, "");
    const condiciones = [`alias.ilike.*${q}*`, `despacho.ilike.*${q}*`, `partes.ilike.*${q}*`];
    if (/^\d{4,23}$/.test(digitos)) condiciones.push(`radicado.ilike.*${digitos}*`);
    const { data: procesos } = await supabase.from("procesos").select("id").or(condiciones.join(",")).limit(1000);
    const ids = (procesos ?? []).map((p) => p.id as string);
    // 2) Avisos cuya actuación o anotación contiene el texto
    const porTexto = supabase
      .from("notificaciones")
      .select(SELECT_AVISO.replace("actuacion:actuaciones(", "actuacion:actuaciones!inner("))
      .eq("usuario_id", perfil.id)
      .or(`actuacion.ilike.*${q}*,anotacion.ilike.*${q}*`, { referencedTable: "actuaciones" });
    const [a, b] = await Promise.all([
      ids.length ? base().in("proceso_id", ids.slice(0, 300)).order("creada_en", { ascending: false }).limit(MAX_AVISOS) : null,
      (soloSinLeer ? porTexto.eq("leida", false) : porTexto).order("creada_en", { ascending: false }).limit(MAX_AVISOS),
    ]);
    const vistos = new Set<string>();
    filas = [...((a?.data ?? []) as unknown as Aviso[]), ...((b.data ?? []) as unknown as Aviso[])]
      .filter((x) => {
        const id = x.id;
        if (vistos.has(id)) return false;
        vistos.add(id);
        return true;
      })
      .sort((x, y) => y.creada_en.localeCompare(x.creada_en))
      .slice(0, MAX_AVISOS);
  }
  const avisos = (filas as Aviso[]).filter((a) => a.proceso && a.actuacion);
  const sinLeer = avisos.filter((a) => !a.leida).length;

  const grupos: { dia: string; items: Aviso[] }[] = [];
  for (const a of avisos) {
    const dia = grupoDe(a.creada_en);
    if (grupos.at(-1)?.dia !== dia) grupos.push({ dia, items: [] });
    grupos.at(-1)!.items.push(a);
  }
  // Sin ningún aviso todavía (bufete recién creado): mostrar lo más reciente que registraron los juzgados en
  // sus procesos, para que la pantalla no quede vacía. Son datos reales de la fuente, marcados como "no es aviso".
  let recientes: Reciente[] = [];
  let recientesDelBufete = false;
  if (avisos.length === 0 && !q && !soloSinLeer) {
    const consulta = (soloMios: boolean) => {
      let c = supabase
        .from("actuaciones")
        .select(SELECT_RECIENTE)
        .eq("proceso.archivado", false)
        .not("fecha", "is", null)
        .order("fecha", { ascending: false })
        .order("creada_en", { ascending: false })
        .limit(MAX_RECIENTES);
      if (soloMios) c = c.eq("proceso.responsable_id", perfil.id);
      return c;
    };
    const { data: mias } = await consulta(true);
    recientes = (mias ?? []) as unknown as Reciente[];
    if (recientes.length === 0) {
      const { data: bufete } = await consulta(false);
      recientes = (bufete ?? []) as unknown as Reciente[];
      recientesDelBufete = recientes.length > 0;
    }
  }

  const conQ = (href: string) => (q ? `${href}${href.includes("?") ? "&" : "?"}q=${encodeURIComponent(q)}` : href);

  return (
    <>
      <Encabezado titulo="Avisos" descripcion="Actuaciones nuevas en los procesos que tienes a cargo.">
        {sinLeer > 0 && (
          <form action={marcarTodasLeidas}>
            <Button variant="outline" size="sm">
              <CheckCheck aria-hidden /> Marcar todas como leídas
            </Button>
          </form>
        )}
      </Encabezado>

      <form method="get" className="mb-3 flex gap-2" role="search">
        {soloSinLeer && <input type="hidden" name="ver" value="sin-leer" />}
        <Label htmlFor="q" className="sr-only">
          Buscar en avisos
        </Label>
        <Input
          id="q"
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Radicado, parte o actuación"
          className="min-w-0 flex-1"
        />
        <Button type="submit" variant="secondary">
          <Search aria-hidden /> Buscar
        </Button>
      </form>

      <div className="mb-4 flex flex-wrap items-center gap-1 text-sm" role="tablist">
        {[
          { href: "/app/notificaciones", texto: "Todos", activo: !soloSinLeer },
          { href: "/app/notificaciones?ver=sin-leer", texto: "Sin leer", activo: soloSinLeer },
        ].map((t) => (
          <Link
            key={t.href}
            href={conQ(t.href)}
            role="tab"
            aria-selected={t.activo}
            className={cn("rounded-full px-3 py-1", t.activo ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent")}
          >
            {t.texto}
          </Link>
        ))}
        {q && (
          <p className="ml-auto text-xs text-muted-foreground" role="status">
            {avisos.length === 1 ? "1 aviso" : `${avisos.length} avisos`} para “{q}” ·{" "}
            <Link href={soloSinLeer ? "/app/notificaciones?ver=sin-leer" : "/app/notificaciones"} className="underline">
              Quitar búsqueda
            </Link>
          </p>
        )}
      </div>

      {avisos.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center">
          <BellOff className="mx-auto size-6 text-muted-foreground" aria-hidden />
          <p className="mt-2 font-medium">
            {q ? `Ningún aviso coincide con “${q}”.` : soloSinLeer ? "No tienes avisos sin leer." : "Aún no hay avisos."}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {q
              ? "Prueba con otra palabra, parte del radicado o el nombre de una parte."
              : "Cuando el robot detecte una actuación nueva en tus procesos, aparecerá aquí y te llegará por correo antes de las 8:00\u00a0a.\u00a0m."}
          </p>
          {recientes.length > 0 && (
            <p className="mt-1 text-sm text-muted-foreground">
              Lo que ya tenían tus procesos al registrarlos no genera avisos: solo lo nuevo desde entonces.
            </p>
          )}
        </div>
      ) : (
        <div className="grid gap-6 [&>*]:min-w-0">
          {grupos.map((g) => (
            <section key={g.dia}>
              <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{g.dia}</h2>
              <ul className="divide-y rounded-lg border">
                {g.items.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/app/procesos/${a.proceso!.id}`}
                      className={cn("flex gap-3 p-3 transition-colors hover:bg-accent", !a.leida && "bg-primary/5")}
                    >
                      <CargandoEnlace />
                      <span
                        className={cn("mt-1.5 size-2 shrink-0 rounded-full", a.leida ? "bg-transparent" : "bg-primary")}
                        aria-label={a.leida ? undefined : "Sin leer"}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {a.proceso!.alias || titulo(a.proceso!.despacho) || radicadoLegible(a.proceso!.radicado)}
                        </p>
                        {resumenPartes(a.proceso!.partes) && (
                          <p className="line-clamp-2 text-xs break-words text-muted-foreground" data-prueba="partes-aviso">{resumenPartes(a.proceso!.partes)}</p>
                        )}
                        <p className={cn("text-sm break-words", !a.leida && "font-semibold")}>{a.actuacion!.actuacion}</p>
                        {a.actuacion!.anotacion && (
                          <p className="text-sm break-words whitespace-pre-line text-muted-foreground" data-prueba="anotacion-aviso">{a.actuacion!.anotacion}</p>
                        )}
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Actuación del {fechaCorta(a.actuacion!.fecha)}
                          {a.proceso!.alias || a.proceso!.despacho ? (
                            <>
                              {" · "}
                              <span className="whitespace-nowrap tabular-nums">{radicadoLegible(a.proceso!.radicado)}</span>
                            </>
                          ) : null}
                          {g.dia === "Anteriores" && ` · aviso del ${fechaCorta(a.creada_en)}`}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {recientes.length > 0 && (
        <section className="mt-6 min-w-0" aria-labelledby="recientes">
          <h2 id="recientes" className="font-semibold">
            Mientras tanto: lo más reciente en {recientesDelBufete ? "los procesos del bufete" : "tus procesos"}
          </h2>
          <p className="mb-2 text-sm text-muted-foreground">
            Últimas actuaciones registradas por los juzgados, según la fuente. No son avisos nuevos.
          </p>
          <ul className="divide-y rounded-lg border">
            {recientes.map((r) => (
              <li key={r.id}>
                <Link href={`/app/procesos/${r.proceso.id}`} className="flex gap-3 p-3 transition-colors hover:bg-accent">
                  <CargandoEnlace />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {r.proceso.alias || titulo(r.proceso.despacho) || radicadoLegible(r.proceso.radicado)}
                    </p>
                        {resumenPartes(r.proceso.partes) && (
                          <p className="line-clamp-2 text-xs break-words text-muted-foreground" data-prueba="partes-aviso">{resumenPartes(r.proceso.partes)}</p>
                        )}
                    <p className="text-sm break-words">{r.actuacion}</p>
                    {r.anotacion && <p className="line-clamp-3 text-sm break-words text-muted-foreground">{r.anotacion}</p>}
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Actuación del {fechaCorta(r.fecha)} · <span className="whitespace-nowrap tabular-nums">{radicadoLegible(r.proceso.radicado)}</span>
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
