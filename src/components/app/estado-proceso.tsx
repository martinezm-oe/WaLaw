import type { EstadoConsulta } from "@/lib/db/tipos";
import { cn } from "@/lib/utils";

const ESTADOS: Record<EstadoConsulta, { texto: string; clase: string }> = {
  ok: { texto: "Al día", clase: "bg-emerald-50 text-emerald-800 ring-emerald-600/20 dark:bg-emerald-950 dark:text-emerald-200" },
  pendiente: { texto: "Pendiente", clase: "bg-sky-50 text-sky-800 ring-sky-600/20 dark:bg-sky-950 dark:text-sky-200" },
  error: { texto: "No consultado", clase: "bg-amber-50 text-amber-900 ring-amber-600/30 dark:bg-amber-950 dark:text-amber-200" },
  no_encontrado: { texto: "No encontrado", clase: "bg-zinc-100 text-zinc-700 ring-zinc-500/20 dark:bg-zinc-800 dark:text-zinc-200" },
};

export function EstadoProceso({ estado, className }: { estado: EstadoConsulta; className?: string }) {
  const e = ESTADOS[estado];
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset", e.clase, className)}>
      {e.texto}
    </span>
  );
}
