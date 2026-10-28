/** Resume, día por día, lo que hizo el robot (tabla robot_ejecuciones) para el panel del dueño. */

export type FilaEjecucion = {
  dia: string; // AAAA-MM-DD (Colombia)
  eslabon: number; // -1 = cierre del día (correos)
  inicio: string;
  fin: string | null;
  procesados: number;
  nuevas: number;
  errores: number;
  nota: string | null;
};

export type ResumenDia = {
  dia: string;
  estado: "completo" | "sin_cerrar" | "no_corrio" | "pendiente";
  inicio: string | null;
  fin: string | null;
  consultas: number;
  errores: number;
  nuevas: number;
  correos: number;
  errorCorreo: boolean;
};

function restarDias(fecha: string, n: number) {
  return new Date(Date.parse(`${fecha}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
}

/**
 * @param hoy fecha de hoy en Colombia (AAAA-MM-DD)
 * @param horaHoy hora actual en Colombia (0-23): antes de las 5 a. m. que hoy no haya corrido es normal
 */
export function resumirRobot(filas: FilaEjecucion[], hoy: string, horaHoy: number, dias = 7): ResumenDia[] {
  const resultado: ResumenDia[] = [];
  for (let i = 0; i < dias; i++) {
    const dia = restarDias(hoy, i);
    const delDia = filas.filter((f) => f.dia === dia);
    const eslabones = delDia.filter((f) => f.eslabon >= 0);
    const cierre = delDia.find((f) => f.nota === "dia_cerrado");
    const inicios = eslabones.map((f) => f.inicio).sort();
    let estado: ResumenDia["estado"];
    if (cierre) estado = "completo";
    else if (eslabones.length > 0) estado = dia === hoy ? "pendiente" : "sin_cerrar";
    else estado = dia === hoy && horaHoy < 5 ? "pendiente" : "no_corrio";
    resultado.push({
      dia,
      estado,
      inicio: inicios[0] ?? null,
      fin: cierre?.fin ?? null,
      consultas: eslabones.reduce((s, f) => s + f.procesados, 0),
      errores: eslabones.reduce((s, f) => s + f.errores, 0),
      nuevas: eslabones.reduce((s, f) => s + f.nuevas, 0),
      correos: cierre?.procesados ?? 0,
      errorCorreo: (cierre?.errores ?? 0) > 0,
    });
  }
  return resultado;
}
