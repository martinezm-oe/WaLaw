/** Supabase devuelve como máximo 1000 filas por consulta (max_rows), aunque se pida más con `limit`. */
export const FILAS_POR_PAGINA = 1000;

type Pagina<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/**
 * Trae todas las filas de una consulta, de a 1000. `consulta(desde, hasta)` debe armar la consulta
 * completa cada vez (con `.range(desde, hasta)`) y tener un orden estable para no saltar ni repetir filas.
 */
export async function todasLasFilas<T>(
  consulta: (desde: number, hasta: number) => Pagina<T>,
  tope = 100_000
): Promise<{ data: T[]; error: { message: string } | null }> {
  const filas: T[] = [];
  for (let desde = 0; desde < tope; desde += FILAS_POR_PAGINA) {
    const { data, error } = await consulta(desde, Math.min(desde + FILAS_POR_PAGINA, tope) - 1);
    if (error) return { data: filas, error };
    filas.push(...(data ?? []));
    if (!data || data.length < FILAS_POR_PAGINA) break;
  }
  return { data: filas, error: null };
}
