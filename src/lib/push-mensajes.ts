/** Textos de las notificaciones en el celular (sin dependencias del servidor, para probarlos). */

export type MensajePush = { titulo: string; cuerpo: string; url: string; etiqueta: string };

/** Resumen de los avisos nuevos de una persona: una sola notificación, no una por actuación. */
export function mensajeAvisos(actuaciones: number, procesos: string[]): MensajePush {
  const n = procesos.length;
  return {
    titulo: actuaciones === 1 ? "1 actuación nueva" : `${actuaciones} actuaciones nuevas`,
    cuerpo:
      n === 1
        ? `En ${procesos[0]}`
        : `En ${n} de tus procesos: ${procesos.slice(0, 2).join(", ")}${n > 2 ? ` y ${n - 2} más` : ""}`,
    url: "/app/notificaciones",
    // Misma etiqueta: una notificación nueva reemplaza la anterior en vez de amontonarse
    etiqueta: "walaw-avisos",
  };
}

export function mensajePrueba(): MensajePush {
  return {
    titulo: "Notificaciones activadas",
    cuerpo: "Así te avisará Walaw cuando haya actuaciones nuevas en tus procesos.",
    url: "/app/notificaciones",
    etiqueta: "walaw-prueba",
  };
}
