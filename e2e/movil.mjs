// Prueba en celular (390 px) con nombres largos: ninguna página debe desbordarse hacia los lados.
// Requiere Supabase local + CPNU falso + app corriendo (ver scripts/probar-todo.sh).
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3000";
const CPNU = "http://127.0.0.1:4448";
const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
);
const SB = env.NEXT_PUBLIC_SUPABASE_URL;
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" };
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};

const t = Date.now().toString(36);
const LARGO = "Ejecutivo Hipotecario Banco Andino de Colombia S.A. contra Comercializadora Internacional del Norte";
const email = `movil.${t}@prueba.co`;
const u = await (
  await fetch(`${SB}/auth/v1/admin/users`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({
      email,
      password: "ClaveSegura123",
      email_confirm: true,
      user_metadata: { nombre: "María Fernanda Gómez Restrepo de Villalobos", bufete: `Gómez Restrepo Villalobos & Asociados Abogados Consultores ${t}` },
    }),
  })
).json();

const nav = await chromium.launch();
const p = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto(`${BASE}/ingresar`);
await p.fill("#email", email);
await p.fill("#password", "ClaveSegura123");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);

await p.goto(`${BASE}/app/procesos/nuevo`);
await p.fill("#radicado", "11001310300120200012300");
await p.fill("#alias", LARGO);
await p.getByRole("button", { name: "Registrar proceso" }).click();
await p.waitForURL(/\/app\/procesos\/[0-9a-f-]+/, { timeout: 60_000 });
const detalle = new URL(p.url()).pathname;
const id = detalle.split("/").pop();

// Una actuación nueva con texto largo, para que haya aviso y "últimos cambios"
const hoy = new Date().toISOString().slice(0, 10);
await fetch(
  `${CPNU}/__agregar?radicado=11001310300120200012300&actuacion=${encodeURIComponent("Auto que resuelve recurso de reposición y en subsidio apelación contra el auto que libró mandamiento de pago")}&anotacion=${encodeURIComponent("SeRepone".repeat(12) + t)}&fecha=${hoy}`,
  { method: "POST" }
);
await fetch(`${SB}/rest/v1/procesos?id=eq.${id}`, {
  method: "PATCH",
  headers: H,
  body: JSON.stringify({ ultima_consulta: new Date(Date.now() - 600_000).toISOString() }),
});
await p.goto(BASE + detalle);
await p.getByRole("button", { name: "Consultar ahora" }).click();
await p.waitForTimeout(4000);

for (const ruta of ["/app", "/app/procesos", detalle, "/app/notificaciones", "/app/equipo", "/app/ajustes", "/app/procesos/nuevo", "/app/reportes", "/app/ayuda"]) {
  await p.goto(BASE + ruta);
  await p.waitForTimeout(300);
  const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
  esperar(ancho <= 390, `${ruta === detalle ? "/app/procesos/[id]" : ruta}: sin desplazamiento hacia los lados (${ancho}px)`);
  if (ancho > 390) {
    // Para diagnosticar: los elementos más profundos que se salen por la derecha
    const culpables = await p.evaluate(() =>
      [...document.querySelectorAll("body *")]
        .filter((el) => el.getBoundingClientRect().right > 391 && ![...el.children].some((h) => h.getBoundingClientRect().right > 391))
        .slice(0, 3)
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)} «${(el.textContent ?? "").trim().slice(0, 40)}»`)
    );
    for (const c of culpables) console.log("       ↳", c);
  }
}

// Computador: el nombre largo del bufete no se sale del menú lateral (antes se cortaba sobre el borde)
await p.setViewportSize({ width: 1280, height: 900 });
await p.goto(`${BASE}/app`);
{
  const bufete = p.locator("[data-prueba=bufete-lateral]");
  const caja = await bufete.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const aside = e.closest("aside").getBoundingClientRect();
    return { derecha: r.right, borde: aside.right, desborda: e.scrollWidth > e.clientWidth + 1 };
  });
  esperar(caja.derecha <= caja.borde && !caja.desborda, `computador: el nombre del bufete cabe en el menú lateral (${Math.round(caja.derecha)} ≤ ${Math.round(caja.borde)} px)`);
  esperar((await bufete.innerText()).includes("Villalobos & Asociados"), "computador: el nombre del bufete se lee (hasta 2 renglones)");
}

await nav.close();
const r = await (await fetch(`${SB}/rest/v1/usuarios?id=eq.${u.id}&select=organizacion_id`, { headers: H })).json();
await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
await fetch(`${SB}/rest/v1/organizaciones?id=eq.${r[0].organizacion_id}`, { method: "DELETE", headers: H });

if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PÁGINAS SE VEN BIEN EN CELULAR");
