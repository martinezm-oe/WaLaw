/**
 * Lectura de radicados pegados en una caja de texto (desde Excel, Word, un correo o WhatsApp).
 * Función pura: se usa igual en el navegador (conteo en vivo) y en el servidor (validación final).
 */

/** Máximo de radicados por cada pegado (cuida a la Rama Judicial y el tiempo de la consulta) */
export const MAX_RADICADOS_PEGADOS = 500;

export type RadicadoInvalido = { valor: string; motivo: string };

export type LecturaPegado = {
  /** Radicados válidos (23 dígitos), sin repetir, en el orden en que se pegaron */
  validos: string[];
  /** Radicados que aparecían más de una vez (se registran una sola vez) */
  repetidos: string[];
  invalidos: RadicadoInvalido[];
  /** Radicados válidos que no se tuvieron en cuenta por pasar el máximo */
  excedentes: number;
};

const SEPARADORES_FUERTES = /[\n\r,;\t|]+/;
const RELLENO = /[\s.\-_/]/g;

function motivoInvalido(digitos: string): string {
  return `Tiene ${digitos.length} ${digitos.length === 1 ? "dígito" : "dígitos"}; un radicado tiene 23.`;
}

/**
 * Separa por saltos de línea, comas, punto y coma, tabuladores o barras.
 * Dentro de cada trozo:
 *  - si al quitar espacios, puntos y guiones quedan exactamente 23 dígitos, es UN radicado
 *    (así funciona "05001 31 03 008 2019 00450 00" o "05001-31-03-008-2019-00450-00");
 *  - si no, se separa por espacios y cada palabra se evalúa por aparte
 *    (así funcionan varios radicados en una misma línea separados por espacio).
 * Las palabras sin ningún dígito (p. ej. el encabezado "Radicado") se ignoran.
 */
export function leerRadicadosPegados(texto: string, maximo = MAX_RADICADOS_PEGADOS): LecturaPegado {
  const validos: string[] = [];
  const vistos = new Set<string>();
  const repetidos = new Set<string>();
  const invalidos: RadicadoInvalido[] = [];
  let excedentes = 0;

  const agregar = (radicado: string) => {
    if (vistos.has(radicado)) {
      repetidos.add(radicado);
      return;
    }
    vistos.add(radicado);
    if (validos.length >= maximo) {
      excedentes++;
      return;
    }
    validos.push(radicado);
  };

  const evaluarPalabra = (palabra: string) => {
    if (!/\d/.test(palabra)) return;
    // Notación científica: el radicado ya llegó dañado desde Excel
    if (/^\d(?:[.,]\d+)?e\+?\d+$/i.test(palabra)) {
      invalidos.push({ valor: palabra, motivo: "Excel lo convirtió en número y se perdieron dígitos." });
      return;
    }
    const digitos = palabra.replace(RELLENO, "");
    if (/^\d{23}$/.test(digitos)) agregar(digitos);
    else if (/^\d+$/.test(digitos)) invalidos.push({ valor: palabra, motivo: motivoInvalido(digitos) });
    else invalidos.push({ valor: palabra, motivo: "Tiene letras o símbolos; un radicado son 23 dígitos." });
  };

  for (const trozo of texto.split(SEPARADORES_FUERTES)) {
    const limpio = trozo.trim();
    if (!limpio) continue;
    const digitos = limpio.replace(RELLENO, "");
    if (/^\d{23}$/.test(digitos)) {
      agregar(digitos);
      continue;
    }
    for (const palabra of limpio.split(/\s+/)) evaluarPalabra(palabra);
  }

  return { validos, repetidos: [...repetidos], invalidos: invalidos.slice(0, 500), excedentes };
}

