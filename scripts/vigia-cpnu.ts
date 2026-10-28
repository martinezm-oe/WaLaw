/**
 * Vigía diario de la Rama Judicial (CPNU), corre en GitHub Actions.
 * Consulta un radicado público real con el MISMO conector que usa el robot y:
 *  - si la Rama cambió el formato de sus respuestas → falla (GitHub le avisa a Oscar por correo);
 *  - si la Rama está caída → solo deja una advertencia (pasa seguido y el robot ya reintenta);
 *  - si todo bien → muestra un resumen.
 * Uso: npx tsx scripts/vigia-cpnu.ts [radicado]
 */
import { crearConectorCpnu, PREFIJO_FORMATO } from "../src/lib/fuentes/cpnu";

// Proceso público del Juzgado 8 Civil del Circuito de Medellín (ver docs/fuentes/cpnu.md)
const RADICADO = process.argv[2] || "05001310300820190045000";
const INTENTOS = 3;
const ESPERA_MS = 60_000;

const conector = crearConectorCpnu();

async function main() {
  for (let intento = 1; intento <= INTENTOS; intento++) {
    const r = await conector.consultarProceso(RADICADO, { completa: false });
    if (r.estado === "ok") {
      const ultima = r.actuaciones[0];
      console.log(`✅ CPNU responde bien (${r.duracionMs} ms, ${r.llamadas} llamadas)`);
      console.log(`   Despacho: ${r.datos.despacho}`);
      console.log(`   Actuaciones en la página 1: ${r.actuaciones.length}`);
      console.log(`   Última: ${ultima?.fecha} · ${ultima?.actuacion}`);
      process.exit(0);
    }
    if (r.estado === "no_encontrado") {
      console.log(`::error::El radicado de prueba ${RADICADO} ya no aparece en CPNU. Puede ser un cambio en la Rama: revisar a mano.`);
      process.exit(1);
    }
    if (r.error.startsWith(PREFIJO_FORMATO)) {
      console.log(`::error::${r.error}`);
      console.log("Hay que actualizar el conector (src/lib/fuentes/cpnu.ts). Mientras tanto el robot marca los procesos como 'No consultado'.");
      process.exit(1);
    }
    console.log(`Intento ${intento}/${INTENTOS}: ${r.error}`);
    if (intento < INTENTOS) await new Promise((res) => setTimeout(res, ESPERA_MS));
  }
  console.log("::warning::La Rama Judicial no respondió en 3 intentos (caída o saturada). No es un cambio de formato.");
}

main();
