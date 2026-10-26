/**
 * Levanta el CPNU falso en el puerto 4448 para probar la app completa en local:
 *   npx tsx tests/servidor-cpnu-falso.ts
 *   CPNU_BASE_URL=http://127.0.0.1:4448 npm start
 * Radicados disponibles (datos de ejemplo, no reales):
 *   05001310300820190045000 → 95 actuaciones
 *   11001310300120200012300 → 3 actuaciones
 */
import http from "node:http";

import { actuacionesDeEjemplo, iniciarCpnuFalso, type EstadoFalso } from "./cpnu-falso";

const estado: EstadoFalso = {
  procesos: {
    "05001310300820190045000": { idProceso: 1, despacho: "JUZGADO 008 CIVIL DEL CIRCUITO DE MEDELLÍN", actuaciones: actuacionesDeEjemplo(95) },
    "11001310300120200012300": { idProceso: 2, despacho: "JUZGADO 001 CIVIL DEL CIRCUITO DE BOGOTÁ", actuaciones: actuacionesDeEjemplo(3, "2026-10-20") },
  },
  llamadas: [],
};
// 20 procesos más para probar el robot: 11001310300220260000100 … 11001310300220260002000
for (let i = 1; i <= 20; i++) {
  const radicado = `110013103002202600${String(i).padStart(3, "0")}00`;
  estado.procesos[radicado] = {
    idProceso: 100 + i,
    despacho: "JUZGADO 002 CIVIL DEL CIRCUITO DE BOGOTÁ",
    actuaciones: actuacionesDeEjemplo(5, "2026-10-1" + (i % 9)),
  };
}

iniciarCpnuFalso(estado).then(({ base }) => {
  // Reenvía el puerto fijo 4448 al servidor falso (que usa un puerto aleatorio)
  http
    .createServer((req, res) => {
      // Control para pruebas: simular que el juzgado publica una actuación nueva
      //   POST /__agregar?radicado=...&actuacion=...&fecha=AAAA-MM-DD
      if (req.method === "POST" && req.url?.startsWith("/__agregar")) {
        const u = new URL(req.url, "http://x");
        const p = estado.procesos[u.searchParams.get("radicado") ?? ""];
        if (!p) {
          res.writeHead(404).end();
          return;
        }
        p.actuaciones.unshift({
          fechaActuacion: u.searchParams.get("fecha") ?? new Date().toISOString().slice(0, 10),
          actuacion: u.searchParams.get("actuacion") ?? "Auto Admite",
          anotacion: u.searchParams.get("anotacion") ?? "actuación de prueba",
        });
        res.writeHead(200).end("ok");
        return;
      }
      // Control: simular caída de la Rama (POST /__caida?status=502&veces=3)
      if (req.method === "POST" && req.url?.startsWith("/__caida")) {
        const u = new URL(req.url, "http://x");
        estado.forzarStatus = Number(u.searchParams.get("status") ?? 502) || undefined;
        estado.fallosRestantes = Number(u.searchParams.get("veces") ?? 3);
        res.writeHead(200).end("ok");
        return;
      }
      const destino = new URL(req.url ?? "/", base);
      http.get(destino, (r) => {
        res.writeHead(r.statusCode ?? 500, r.headers);
        r.pipe(res);
      });
    })
    .listen(4448, "127.0.0.1", () => console.log("CPNU falso en http://127.0.0.1:4448"));
});
