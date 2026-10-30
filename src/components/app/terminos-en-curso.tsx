import { CalendarPlus } from "lucide-react";
import Link from "next/link";

import { CargandoEnlace } from "@/components/app/cargando-enlace";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fechaCorta, radicadoLegible, titulo } from "@/lib/formato";
import { fechaBogota } from "@/lib/suscripcion";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

type Fila = {
  id: string;
  actuacion: string;
  fecha_inicio_termino: string;
  fecha_fin_termino: string;
  proceso: { id: string; alias: string | null; radicado: string; despacho: string | null };
};

/** Días calendario entre hoy (Colombia) y una fecha AAAA-MM-DD. */
export function diasHasta(fecha: string, hoy: string) {
  return Math.round((Date.parse(`${fecha}T12:00:00Z`) - Date.parse(`${hoy}T12:00:00Z`)) / 86_400_000);
}

/**
 * Términos que los despachos publicaron en la Consulta de Procesos (fecha inicia / finaliza término)
 * y que aún no han vencido. Walaw NO calcula términos: muestra lo que publicó el despacho.
 */
export async function TerminosEnCurso({ limite = 8 }: { limite?: number }) {
  const supabase = await createClient();
  const hoy = fechaBogota();
  const { data } = await supabase
    .from("actuaciones")
    .select("id, actuacion, fecha_inicio_termino, fecha_fin_termino, proceso:procesos!inner(id, alias, radicado, despacho, archivado)")
    .gte("fecha_fin_termino", hoy)
    .not("fecha_inicio_termino", "is", null)
    .eq("proceso.archivado", false)
    .order("fecha_fin_termino")
    .limit(200);
  // Si inicia y finaliza el mismo día (p. ej. una fijación en estado) no es un término que haya que vigilar
  const terminos = ((data ?? []) as unknown as Fila[]).filter((a) => a.fecha_inicio_termino !== a.fecha_fin_termino).slice(0, limite);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Términos publicados</CardTitle>
        <CardDescription>Los que aún no vencen, según lo que publicó cada despacho. Verifícalos siempre en el expediente.</CardDescription>
      </CardHeader>
      <CardContent>
        {terminos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ningún despacho ha publicado términos en curso en tus procesos.</p>
        ) : (
          <ul className="grid gap-3 [&>*]:min-w-0">
            {terminos.map((t) => {
              const dias = diasHasta(t.fecha_fin_termino, hoy);
              return (
                <li key={t.id}>
                  <Link href={`/app/procesos/${t.proceso.id}`} className="block hover:underline">
                    <CargandoEnlace />
                    <p className="truncate text-sm font-medium">{t.proceso.alias || titulo(t.proceso.despacho) || radicadoLegible(t.proceso.radicado)}</p>
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">{t.actuacion}</p>
                  {(t.proceso.alias || t.proceso.despacho) && (
                    <p className="text-xs whitespace-nowrap text-muted-foreground tabular-nums" data-prueba="radicado-termino">{radicadoLegible(t.proceso.radicado)}</p>
                  )}
                  <p className={cn("text-xs", dias <= 2 ? "font-medium text-amber-800 dark:text-amber-300" : "text-muted-foreground")}>
                    Vence el {fechaCorta(t.fecha_fin_termino)} · {dias === 0 ? "hoy" : dias === 1 ? "mañana" : `en ${dias} días`}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        {terminos.length > 0 && (
          <a
            href="/app/terminos/calendario"
            download
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            <CalendarPlus className="size-4" aria-hidden /> Agregar a mi calendario
          </a>
        )}
      </CardContent>
    </Card>
  );
}
