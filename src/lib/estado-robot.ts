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
  /** 'manana' (madrugada, con correos) o 'tarde' (segunda revisión, sin correos). Sin dato = mañana. */
  turno?: "manana" | "tarde" | null;
};

export type ResumenTarde = {
  estado: "completa" | "sin_cerrar" | "no_corrio" | "pendiente";
  fin: string | null;
  consultas: number;
  errores: number;
  nuevas: number;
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
  /** Segunda revisión del día (3:00 p. m.) */
  tarde: ResumenTarde;
};

/** La revisión de la tarde arranca entre las 3:00 y las 3:59 p. m.: antes de las 4 p. m. es normal que no haya corrido */
const HORA_INICIO_TARDE = 16;

function resumirTarde(delDia: FilaEjecucion[], esHoy: boolean, horaHoy: number): ResumenTarde {
  const eslabones = delDia.filter((f) => f.eslabon >= 0);
  const cierre = delDia.find((f) => f.nota === "tarde_cerrada");
  let estado: ResumenTarde["estado"];
  if (cierre) estado = "completa";
  else if (eslabones.length > 0) estado = esHoy ? "pendiente" : "sin_cerrar";
  else estado = esHoy && horaHoy < HORA_INICIO_TARDE ? "pendiente" : "no_corrio";
  return {
    estado,
    fin: cierre?.fin ?? null,
    consultas: eslabones.reduce((s, f) => s + f.procesados, 0),
    errores: eslabones.reduce((s, f) => s + f.errores, 0),
    nuevas: eslabones.reduce((s, f) => s + f.nuevas, 0),
  };
}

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
    const todasDelDia = filas.filter((f) => f.dia === dia);
    const delDia = todasDelDia.filter((f) => f.turno !== "tarde");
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
      tarde: resumirTarde(todasDelDia.filter((f) => f.turno === "tarde"), dia === hoy, horaHoy),
    });
  }
  return resultado;
}
