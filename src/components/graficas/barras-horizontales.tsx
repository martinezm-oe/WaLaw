/** Barras horizontales de una sola serie con el valor en la punta (texto en tinta normal, no del color de la barra). */
export function BarrasHorizontales({ filas, vacio }: { filas: { etiqueta: string; valor: number; href?: string }[]; vacio: string }) {
  const max = Math.max(...filas.map((f) => f.valor), 0);
  if (filas.length === 0 || max === 0) return <p className="text-sm text-muted-foreground">{vacio}</p>;
  return (
    <ul className="grid gap-3">
      {filas.map((f) => (
        <li key={f.etiqueta} className="grid gap-1">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            {f.href ? (
              <a href={f.href} className="truncate hover:underline">
                {f.etiqueta}
              </a>
            ) : (
              <span className="truncate">{f.etiqueta}</span>
            )}
            <span className="font-medium tabular-nums">{f.valor.toLocaleString("es-CO")}</span>
          </div>
          <div className="h-2 rounded-full bg-primary/10" aria-hidden>
            <div className="h-full rounded-full bg-primary" style={{ width: `${(f.valor / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
