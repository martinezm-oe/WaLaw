/**
 * Levanta el CPNU falso en el puerto 4448 para probar la app completa en local:
 *   npx tsx tests/servidor-cpnu-falso.ts
 *   CPNU_BASE_URL=http://127.0.0.1:4448 npm start
 * Cada actuación "con documentos" tiene 2 documentos de ejemplo (POST /__documentos para cambiarlos).
 * Radicados disponibles (datos de ejemplo, no reales):
 *   05001310300820190045000 → 95 actuaciones
 *   11001310300120200012300 → 3 actuaciones
 * También levanta Publicaciones Procesales FALSO en el 4450 (PUBLICACIONES_BASE_URL=http://127.0.0.1:4450):
 *   despacho 050013103008 publica documentos del 2019-00450 (radicado 05001310300820190045000)
 */
import http from "node:http";

import { actuacionesDeEjemplo, iniciarCpnuFalso, type EstadoFalso } from "./cpnu-falso";
import { atenderPublicaciones, publicacion, type EstadoPublicacionesFalso } from "./publicaciones-falso";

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
      // Control: simular una Rama lenta (POST /__lenta?ms=4000; ms=0 la vuelve normal)
      if (req.method === "POST" && req.url?.startsWith("/__lenta")) {
        const u = new URL(req.url, "http://x");
        estado.demoraMs = Number(u.searchParams.get("ms") ?? 0) || undefined;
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
      // Control: documentos de una actuación (POST /__documentos?id=<idRegActuacion>&nombres=a.pdf,b.pdf; sin nombres = ninguno)
      if (req.method === "POST" && req.url?.startsWith("/__documentos")) {
        const u = new URL(req.url, "http://x");
        const nombres = (u.searchParams.get("nombres") ?? "").split(",").filter(Boolean);
        (estado.documentos ??= {})[Number(u.searchParams.get("id"))] = nombres.map((nombre) => ({ nombre }));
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

// ---------------------------------------------------------------------
// Resend FALSO (puerto 4449): guarda los correos en memoria para revisarlos
//   GET /__correos → lista · DELETE /__correos → borra
// ---------------------------------------------------------------------
const correos: unknown[] = [];
http
  .createServer((req, res) => {
    let cuerpo = "";
    req.on("data", (c) => (cuerpo += c));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/__correos" && req.method === "GET") return res.end(JSON.stringify(correos));
      if (req.url === "/__correos" && req.method === "DELETE") {
        correos.length = 0;
        return res.end("[]");
      }
      if (req.method === "POST" && (req.url === "/emails" || req.url === "/emails/batch")) {
        if (!String(req.headers.authorization ?? "").startsWith("Bearer re_")) {
          res.statusCode = 401;
          return res.end(JSON.stringify({ message: "API key inválida" }));
        }
        const datos = JSON.parse(cuerpo);
        const lista = Array.isArray(datos) ? datos : [datos];
        correos.push(...lista);
        return res.end(JSON.stringify({ data: lista.map((_, i) => ({ id: `falso-${correos.length + i}` })) }));
      }
      res.statusCode = 404;
      res.end("{}");
    });
  })
  .listen(4449, "127.0.0.1", () => console.log("Resend falso en http://127.0.0.1:4449"));

// ---------------------------------------------------------------------
// Publicaciones Procesales FALSO (puerto 4450)
//   POST /__publicar?despacho=050013103008&fecha=AAAA-MM-DD&nombre=2019-00450 Auto.pdf → nueva publicación
//   POST /__caida?status=502 (y status=0 para recuperarse)
// ---------------------------------------------------------------------
const hoyBogota = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
const haceDias = (n: number) => new Date(Date.now() - n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
const publicaciones: EstadoPublicacionesFalso = {
  despachos: {
    "050013103008": [
      publicacion(haceDias(3), ["estado del día.pdf", "2019-00450 Auto Fija Fecha Audiencia.pdf", "2021-00077 Auto Admite.pdf"]),
      publicacion(haceDias(8), ["2019-00450 Auto Requiere Al Demandante.pdf"]),
    ],
  },
  llamadas: [],
};
http
  .createServer((req, res) => {
    const u = new URL(req.url ?? "/", "http://x");
    if (req.method === "POST" && u.pathname === "/__publicar") {
      const despacho = u.searchParams.get("despacho") ?? "";
      (publicaciones.despachos[despacho] ??= []).unshift(
        publicacion(u.searchParams.get("fecha") ?? hoyBogota(), [u.searchParams.get("nombre") ?? "documento.pdf"])
      );
      return res.writeHead(200).end("ok");
    }
    if (req.method === "POST" && u.pathname === "/__caida") {
      publicaciones.forzarStatus = Number(u.searchParams.get("status")) || undefined;
      return res.writeHead(200).end("ok");
    }
    if (!atenderPublicaciones(publicaciones, req, res)) res.writeHead(404).end();
  })
  .listen(4450, "127.0.0.1", () => console.log("Publicaciones Procesales falso en http://127.0.0.1:4450"));
