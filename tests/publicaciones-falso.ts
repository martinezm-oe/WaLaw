/**
 * Publicaciones Procesales FALSO para pruebas: imita la estructura de las páginas reales
 * (verificada el 28-oct-2026, ver docs/fuentes/publicaciones.md) con datos de ejemplo.
 * Así las pruebas nunca dependen de que el portal de la Rama esté arriba.
 */
import http from "node:http";
import type { AddressInfo } from "node:net";

const PORTLET = "co_com_avanti_efectosProcesales_PublicacionesEfectosProcesalesPortletV2_INSTANCE_BIyXQFHVaYaq";
const NS = `_${PORTLET}_`;

export type PublicacionFalsa = {
  articleId: string;
  titulo: string;
  fecha: string; // AAAA-MM-DD
  documentos: { uuid: string; nombre: string }[];
};

export type EstadoPublicacionesFalso = {
  /** código del despacho (12 dígitos) → publicaciones */
  despachos: Record<string, PublicacionFalsa[]>;
  forzarStatus?: number;
  /** Simula que la Rama cambió el portal */
  formato?: "cambiado";
  llamadas: string[];
};

let siguienteId = 900_000;
/** Crea una publicación de ejemplo (para pruebas y para el servidor de desarrollo) */
export function publicacion(fecha: string, nombres: string[], titulo?: string): PublicacionFalsa {
  const id = String(++siguienteId);
  return {
    articleId: id,
    titulo: titulo ?? `Notificación por Estado No.${id.slice(-3)} de ${fecha}`,
    fecha,
    documentos: nombres.map((nombre, i) => ({ uuid: `00000000-0000-4000-8000-${id.padStart(8, "0")}${String(i).padStart(4, "0")}`, nombre })),
  };
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function enlaceDetalle(p: PublicacionFalsa) {
  const q = new URLSearchParams({
    p_p_id: PORTLET,
    p_p_lifecycle: "0",
    [`${NS}jspPage`]: "/META-INF/resources/detail.jsp",
    [`${NS}articleId`]: p.articleId,
  });
  // Igual que la real: dirección absoluta con puerto :443 y &amp; en el HTML
  return esc(`https://publicacionesprocesales.ramajudicial.gov.co:443/web/publicaciones-procesales/inicio?${q}`);
}

function paginaListado(despacho: string, pubs: PublicacionFalsa[], total: number) {
  const items = pubs
    .map(
      (p) => `<div class="card-pub">
  <a href="${enlaceDetalle(p)}" title="Ver ${esc(p.titulo)}" target="_self"> ${esc(p.titulo)} </a>
  <p>Categorías | </p><p><b>Tipo de publicación:</b>Notificaciones por Estados</p>
  <p><b>Despacho:</b>${despacho} - JUZGADO DE EJEMPLO</p>
  <p><b>Fecha de Publicación:</b></p><p> ${p.fecha} </p>
  <a class="btn btn-round" href="${enlaceDetalle(p)}" title="Ver ${esc(p.titulo)}"> Ver detalle </a>
</div>`
    )
    .join("\n");
  return `<!DOCTYPE html><html><head><title>Inicio - Publicaciones Procesales</title></head><body>
<a href="https://www.facebook.com/x" title="Ver @Facebook">f</a>
<div id="p_p_id_${PORTLET}_"><div class="col-md-12 e-procesales">${items}
<small class="search-results"> Mostrando ${total} resultados. </small></div></div></body></html>`;
}

function paginaDetalle(p: PublicacionFalsa) {
  const filas = p.documentos
    .map(
      (d) =>
        `<tr> <td><a href="/c/document_library/get_file?uuid=${d.uuid}&groupId=6098902" target="_blank"> ${esc(d.nombre)} </a></td> <td>${p.fecha}</td> </tr>`
    )
    .join("\n");
  return `<!DOCTYPE html><html><head><title>Inicio - Publicaciones Procesales</title></head><body>
<div id="p_p_id_${PORTLET}_"><h2>${esc(p.titulo)}</h2>
<table id="tabla-docs-1-0"><thead><tr><th>Nombre del Documento</th><th>Fecha Incorporación</th></tr></thead><tbody>
${filas}
</tbody></table></div></body></html>`;
}

/** Atiende una petición; devuelve false si la ruta no es del portal falso */
export function atenderPublicaciones(estado: EstadoPublicacionesFalso, req: http.IncomingMessage, res: http.ServerResponse) {
  const u = new URL(req.url ?? "/", "http://x");
  if (u.pathname !== "/web/publicaciones-procesales/inicio") return false;
  estado.llamadas.push(u.search);
  if (estado.forzarStatus) {
    res.writeHead(estado.forzarStatus, { "Content-Type": "text/html" }).end("<html>Bad Gateway</html>");
    return true;
  }
  res.setHeader("Content-Type", "text/html;charset=UTF-8");
  if (estado.formato === "cambiado") {
    res.end("<html><body>Sitio en mantenimiento</body></html>");
    return true;
  }
  const p = (n: string) => u.searchParams.get(NS + n);
  const articleId = p("articleId");
  if (articleId) {
    const pub = Object.values(estado.despachos).flat().find((x) => x.articleId === articleId);
    res.end(pub ? paginaDetalle(pub) : paginaListado("", [], 0));
    return true;
  }
  const despacho = p("idDespacho") ?? "";
  const desde = p("fechaInicio") ?? "0000-00-00";
  const hasta = p("fechaFin") ?? "9999-99-99";
  const delta = Number(p("delta") ?? 20);
  const cur = Number(p("cur") ?? 1);
  const todas = (estado.despachos[despacho] ?? [])
    .filter((x) => x.fecha >= desde && x.fecha <= hasta)
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  res.end(paginaListado(despacho, todas.slice((cur - 1) * delta, cur * delta), todas.length));
  return true;
}

export async function iniciarPublicacionesFalso(estado: EstadoPublicacionesFalso, puerto = 0) {
  const servidor = http.createServer((req, res) => {
    if (!atenderPublicaciones(estado, req, res)) res.writeHead(404).end();
  });
  await new Promise<void>((ok) => servidor.listen(puerto, "127.0.0.1", ok));
  const { port } = servidor.address() as AddressInfo;
  return { base: `http://127.0.0.1:${port}`, cerrar: () => new Promise<void>((ok) => servidor.close(() => ok())) };
}
