import * as React from "react";

import { cn } from "@/lib/utils";

const estilos = {
  error: "border-red-600/30 bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200",
  exito: "border-emerald-600/30 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  info: "border-primary/20 bg-primary/5 text-foreground",
} as const;

function Alerta({
  tipo = "info",
  className,
  ...props
}: React.ComponentProps<"div"> & { tipo?: keyof typeof estilos }) {
  return (
    <div
      role={tipo === "error" ? "alert" : "status"}
      className={cn("rounded-md border px-3 py-2 text-sm", estilos[tipo], className)}
      {...props}
    />
  );
}

export { Alerta };
